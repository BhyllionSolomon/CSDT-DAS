package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.*;
import com.kdu.csdtdas.backend.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;

@Service
@Transactional
public class ProjectGroupMessagingService {
    private final UserRepository users;
    private final ProjectSupervisionRepository supervisions;
    private final ProjectGroupMessageRepository messages;
    private final ProjectGroupMessageAttachmentRepository attachments;
    private final WebPushNotificationService pushNotifications;
    public ProjectGroupMessagingService(UserRepository users, ProjectSupervisionRepository supervisions, ProjectGroupMessageRepository messages,
            ProjectGroupMessageAttachmentRepository attachments, WebPushNotificationService pushNotifications) {
        this.users=users; this.supervisions=supervisions; this.messages=messages; this.attachments=attachments;
        this.pushNotifications=pushNotifications;
    }
    public record MessageDto(Long id, Long senderId, String sender, String content, String createdAt, String editedAt, String attachmentName, String attachmentType, boolean mine) {}
    public record GroupView(Long sessionId, String session, String supervisor, List<String> members, List<MessageDto> messages) {}
    public record Attachment(String name, String type, byte[] data) {}

    @Transactional(readOnly=true)
    public GroupView group(String username, Long sessionId) {
        User actor=user(username); ProjectSupervision p=resolve(actor,sessionId);
        List<ProjectSupervision> groupRows=groupSupervisions(sessionId,p.getSupervisor().getId());
        List<Long> supervisionIds=groupRows.stream().map(ProjectSupervision::getId).toList();
        List<ProjectGroupMessage> rows=messages.findBySupervision_IdInOrderByCreatedAtAsc(supervisionIds);
        List<String> members=groupRows.stream().map(x->x.getStudent().getFullName()).distinct().sorted().toList();
        return new GroupView(sessionId,p.getAcademicSession().getName(),p.getSupervisor().getFullName(),members,
            rows.stream().map(m->dto(m,actor)).toList());
    }
    public GroupView edit(String username, Long messageId, String content) {
        User actor=user(username);
        ProjectGroupMessage message=messages.findById(messageId).orElseThrow(()->bad("Message not found."));
        ProjectSupervision own=resolve(actor,message.getSupervision().getAcademicSession().getId());
        if(!own.getSupervisor().getId().equals(message.getSupervision().getSupervisor().getId())) throw bad("You are not a member of this project group.");
        if(!message.getSender().getId().equals(actor.getId())) throw new org.springframework.security.access.AccessDeniedException("You can edit only messages you sent.");
        String revised=content==null?"":content.trim();
        if(revised.isBlank()||revised.length()>2000) throw bad("Edited message must contain 1 to 2,000 characters.");
        message.setContent(revised); message.setEditedAt(LocalDateTime.now()); messages.save(message);
        return group(username,message.getSupervision().getAcademicSession().getId());
    }

    public GroupView send(String username, Long sessionId, String content, MultipartFile file) {
        User actor=user(username); ProjectSupervision p=resolve(actor,sessionId);
        String text=content==null?"":content.trim();
        if(text.length()>2000) throw bad("Messages must not exceed 2,000 characters.");
        if(text.isBlank() && (file==null || file.isEmpty())) throw bad("Write a message or attach a Word document.");
        ProjectGroupMessage m=new ProjectGroupMessage(); m.setSupervision(p); m.setSender(actor); m.setContent(text);
        byte[] attachmentBytes=null;
        if(file!=null && !file.isEmpty()) {
            String name=file.getOriginalFilename()==null?"":file.getOriginalFilename();
            String lower=name.toLowerCase(Locale.ROOT);
            if(!(lower.endsWith(".doc")||lower.endsWith(".docx"))) throw bad("Only Word documents (.doc or .docx) are allowed.");
            if(file.getSize()>5L*1024*1024) throw bad("The Word document must not exceed 5 MB.");
            try { attachmentBytes=file.getBytes(); } catch(IOException e){throw bad("The attachment could not be read.");}
            m.setAttachmentName(name.replace("/", "_").replace(String.valueOf((char)92), "_").replace(String.valueOf((char)13), "_").replace(String.valueOf((char)10), "_"));
            m.setAttachmentType(lower.endsWith(".docx")?"application/vnd.openxmlformats-officedocument.wordprocessingml.document":"application/msword");
        }
        messages.save(m);
        if(file!=null && !file.isEmpty()) attachments.save(new ProjectGroupMessageAttachment(m, attachmentBytes));
        for (ProjectSupervision member : groupSupervisions(sessionId, p.getSupervisor().getId())) {
            User recipient = users.findFirstByStudent_Id(member.getStudent().getId()).orElse(null);
            if (recipient != null && !recipient.getId().equals(actor.getId())) {
                pushNotifications.notifyUser(recipient.getId(), actor.getFullName(), m.getId(), "/my-project?openMessages=1");
            }
        }
        User supervisor = p.getSupervisor();
        if (!supervisor.getId().equals(actor.getId())) {
            pushNotifications.notifyUser(supervisor.getId(), actor.getFullName(), m.getId(), "/my-project-students");
        }
        return group(username,sessionId);
    }
    @Transactional(readOnly=true)
    public Attachment attachment(String username, Long messageId) {
        User actor=user(username); ProjectGroupMessage m=messages.findById(messageId).orElseThrow(()->bad("Attachment not found."));
        ProjectSupervision own=resolve(actor,m.getSupervision().getAcademicSession().getId());
        if(!own.getSupervisor().getId().equals(m.getSupervision().getSupervisor().getId())) throw bad("You are not a member of this project group.");
        byte[] data=attachments.findByMessage_Id(messageId).map(ProjectGroupMessageAttachment::getData)
            .orElseThrow(()->bad("This message has no attachment."));
        return new Attachment(m.getAttachmentName(),m.getAttachmentType(),data);
    }
    private List<ProjectSupervision> groupSupervisions(Long sessionId, Long supervisorId) {
        return supervisions.findForSession(sessionId).stream().filter(x->x.getSupervisor().getId().equals(supervisorId)).toList();
    }
    private ProjectSupervision resolve(User actor, Long sessionId) {
        if(sessionId==null) throw bad("Select an academic session.");
        return supervisions.findForSession(sessionId).stream().filter(p->
            actor.getStudent()!=null ? p.getStudent().getId().equals(actor.getStudent().getId())
            : p.getSupervisor().getId().equals(actor.getId()))
            .findFirst().orElseThrow(()->bad("You are not a member of a project supervision group for this session."));
    }
    private MessageDto dto(ProjectGroupMessage m, User actor) {
        return new MessageDto(m.getId(),m.getSender().getId(),m.getSender().getFullName(),m.getContent(),
            m.getCreatedAt().toString(),m.getEditedAt()==null?null:m.getEditedAt().toString(),m.getAttachmentName(),m.getAttachmentType(),m.getSender().getId().equals(actor.getId()));
    }
    private User user(String username){return users.findByUsername(username).orElseThrow(()->bad("User not found."));}
    private IllegalArgumentException bad(String message){return new IllegalArgumentException(message);}
}