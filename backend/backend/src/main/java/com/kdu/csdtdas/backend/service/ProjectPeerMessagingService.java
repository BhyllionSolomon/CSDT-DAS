package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.*;
import com.kdu.csdtdas.backend.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.*;

@Service
@Transactional
public class ProjectPeerMessagingService {
    private final UserRepository users;
    private final ProjectSupervisionRepository supervisions;
    private final ProjectPeerMessageRepository messages;
    private final WebPushNotificationService pushNotifications;
    public ProjectPeerMessagingService(UserRepository users, ProjectSupervisionRepository supervisions,
            ProjectPeerMessageRepository messages, WebPushNotificationService pushNotifications) {
        this.users=users; this.supervisions=supervisions; this.messages=messages;
        this.pushNotifications=pushNotifications;
    }
    public record PeerDto(Long userId, String fullName, String matricNumber, String programme) {}
    public record SendRequest(Long sessionId, Long recipientUserId, String content) {}
    public record MessageDto(Long id, Long senderId, String sender, String content, String createdAt,
            String readAt, String editedAt, boolean mine) {}
    public record ThreadView(Long sessionId, Long peerUserId, String peerName, List<MessageDto> messages) {}

    @Transactional(readOnly=true)
    public List<PeerDto> search(String username, Long sessionId, String query) {
        User actor=student(username);
        requireAllocated(actor, sessionId);
        String q=query==null?"":query.trim().toLowerCase(Locale.ROOT);
        if(q.length()<2) return List.of();
        Set<Long> allocated=allocatedStudentIds(sessionId);
        return allocated.stream().filter(id -> !id.equals(actor.getStudent().getId()))
            .map(id -> users.findFirstByStudent_Id(id).orElse(null))
            .filter(Objects::nonNull)
            .filter(u -> Boolean.TRUE.equals(u.getActive()) && u.getRoles().contains("STUDENT"))
            .filter(u -> u.getFullName().toLowerCase(Locale.ROOT).contains(q)
                || u.getStudent().getMatricNumber().toLowerCase(Locale.ROOT).contains(q))
            .sorted(Comparator.comparing(User::getFullName, String.CASE_INSENSITIVE_ORDER))
            .limit(25)
            .map(u -> new PeerDto(u.getId(),u.getFullName(),u.getStudent().getMatricNumber(),
                u.getStudent().getProgramme()==null?"":u.getStudent().getProgramme().getName()))
            .toList();
    }

    @Transactional(readOnly=true)
    public ThreadView thread(String username, Long sessionId, Long peerId) {
        User actor=student(username);
        User peer=users.findById(peerId).orElseThrow(()->bad("Student not found."));
        validatePair(actor,peer,sessionId);
        return view(actor,peer,sessionId);
    }

    public ThreadView edit(String username, Long messageId, String content) {
        User actor=student(username);
        ProjectPeerMessage message=messages.findById(messageId).orElseThrow(()->bad("Message not found."));
        if(!message.getSender().getId().equals(actor.getId())) throw new org.springframework.security.access.AccessDeniedException("You can edit only messages you sent.");
        String revised=content==null?"":content.trim();
        if(revised.isBlank()||revised.length()>2000) throw bad("Edited message must contain 1 to 2,000 characters.");
        User peer=message.getRecipient(); validatePair(actor,peer,message.getAcademicSession().getId());
        message.setContent(revised); message.setEditedAt(LocalDateTime.now()); messages.save(message);
        return view(actor,peer,message.getAcademicSession().getId());
    }

    public ThreadView send(String username, SendRequest req) {
        User actor=student(username);
        if(req==null||req.sessionId()==null||req.recipientUserId()==null) throw bad("Choose a student to message.");
        String content=req.content()==null?"":req.content().trim();
        if(content.isBlank()||content.length()>2000) throw bad("Write a message of 1 to 2,000 characters.");
        User peer=users.findById(req.recipientUserId()).orElseThrow(()->bad("Student not found."));
        validatePair(actor,peer,req.sessionId());
        ProjectPeerMessage m=new ProjectPeerMessage();
        m.setAcademicSession(supervisions.findForSession(req.sessionId()).get(0).getAcademicSession());
        m.setSender(actor); m.setRecipient(peer); m.setContent(content);
        messages.save(m);
        pushNotifications.notifyUser(peer.getId(), actor.getFullName(), m.getId(), "/project-peer-messages");
        return view(actor,peer,req.sessionId());
    }

    private ThreadView view(User actor, User peer, Long sessionId) {
        List<ProjectPeerMessage> rows=messages.conversation(sessionId,actor.getId(),peer.getId());
        LocalDateTime now=LocalDateTime.now();
        for(ProjectPeerMessage m:rows) if(m.getRecipient().getId().equals(actor.getId())&&m.getReadAt()==null)m.setReadAt(now);
        return new ThreadView(sessionId,peer.getId(),peer.getFullName(),rows.stream().map(m ->
            new MessageDto(m.getId(),m.getSender().getId(),m.getSender().getFullName(),m.getContent(),
                m.getCreatedAt().toString(),m.getReadAt()==null?null:m.getReadAt().toString(),m.getEditedAt()==null?null:m.getEditedAt().toString(),
                m.getSender().getId().equals(actor.getId()))).toList());
    }
    private void validatePair(User actor,User peer,Long sessionId) {
        if(peer.getStudent()==null||!peer.getRoles().contains("STUDENT")||!Boolean.TRUE.equals(peer.getActive())
                || !"ACTIVE".equalsIgnoreCase(peer.getStudent().getStatus()))
            throw bad("Peer messaging is available only between active, activated project students.");
        requireAllocated(actor,sessionId); requireAllocated(peer,sessionId);
        if(actor.getId().equals(peer.getId())) throw bad("Choose another student.");
    }
    private Set<Long> allocatedStudentIds(Long sessionId) {
        Set<Long> ids=new HashSet<>();
        for(ProjectSupervision p:supervisions.findForSession(sessionId)) ids.add(p.getStudent().getId());
        return ids;
    }
    private void requireAllocated(User u,Long sessionId) {
        if(u.getStudent()==null||!allocatedStudentIds(sessionId).contains(u.getStudent().getId()))
            throw bad("Peer messaging is available only to students allocated to a supervisor in this academic session.");
    }
    private User student(String username) {
        User u=users.findByUsername(username).orElseThrow(()->bad("User not found."));
        if(!u.getRoles().contains("STUDENT")||u.getStudent()==null||!Boolean.TRUE.equals(u.getActive())
                || !"ACTIVE".equalsIgnoreCase(u.getStudent().getStatus()))
            throw bad("Only active, activated project students can use peer messaging.");
        return u;
    }
    private IllegalArgumentException bad(String message){return new IllegalArgumentException(message);}
}
