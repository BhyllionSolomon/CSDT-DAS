package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.DirectMessage;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.DirectMessageRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.*;

@Service
@Transactional
public class DirectMessagingService {
    private final UserRepository users;
    private final DirectMessageRepository messages;
    public DirectMessagingService(UserRepository users, DirectMessageRepository messages) {
        this.users=users; this.messages=messages;
    }
    public record Person(Long id, String fullName, String username, String role, String matricNumber, String programme, String level) {}
    public record MessageView(Long id, Long senderId, String sender, Long recipientId, String content, String createdAt, String readAt, boolean mine) {}
    public record ThreadView(Person person, List<MessageView> messages) {}
    public record InboxView(Person person, String lastMessage, String lastMessageAt, boolean lastMessageMine, String lastMessageReadAt, long unreadCount) {}
    public record SendRequest(Long recipientId, String content) {}

    @Transactional(readOnly=true)
    public List<Person> search(String username, String query) {
        User actor = current(username);
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        if (q.length() < 2) return List.of();
        return users.searchActiveUsers(actor.getId(), q, PageRequest.of(0,20)).stream().map(this::person).toList();
    }
    @Transactional(readOnly=true)
    public List<InboxView> inbox(String username) {
        User actor=current(username);
        Map<Long, List<DirectMessage>> grouped=new LinkedHashMap<>();
        for (DirectMessage m : messages.allForUser(actor.getId())) {
            Long otherId=m.getSender().getId().equals(actor.getId())?m.getRecipient().getId():m.getSender().getId();
            grouped.computeIfAbsent(otherId,k->new ArrayList<>()).add(m);
        }
        List<InboxView> result=new ArrayList<>();
        for (List<DirectMessage> thread : grouped.values()) {
            DirectMessage latest=thread.get(0);
            User other=latest.getSender().getId().equals(actor.getId())?latest.getRecipient():latest.getSender();
            long unread=thread.stream().filter(m->m.getRecipient().getId().equals(actor.getId())&&m.getReadAt()==null).count();
            result.add(new InboxView(person(other),latest.getContent(),latest.getCreatedAt().toString(),
                latest.getSender().getId().equals(actor.getId()),latest.getReadAt()==null?null:latest.getReadAt().toString(),unread));
        }
        return result;
    }
    public ThreadView conversation(String username, Long recipientId) {
        User actor=current(username); User other=users.findById(recipientId).orElseThrow(()->bad("Recipient not found."));
        if (actor.getId().equals(other.getId()) || !Boolean.TRUE.equals(other.getActive())) throw bad("This recipient is unavailable.");
        List<DirectMessage> rows=messages.conversation(actor.getId(),other.getId());
        LocalDateTime now=LocalDateTime.now();
        rows.stream().filter(m->m.getRecipient().getId().equals(actor.getId()) && m.getReadAt()==null).forEach(m->m.setReadAt(now));
        return new ThreadView(person(other), rows.stream().map(m->view(m,actor)).toList());
    }
    public ThreadView send(String username, SendRequest request) {
        User actor=current(username);
        if(request==null || request.recipientId()==null) throw bad("Select a recipient.");
        String content=request.content()==null?"":request.content().trim();
        if(content.isBlank() || content.length()>2000) throw bad("Message must contain 1 to 2,000 characters.");
        User other=users.findById(request.recipientId()).orElseThrow(()->bad("Recipient not found."));
        if(actor.getId().equals(other.getId()) || !Boolean.TRUE.equals(other.getActive())) throw bad("This recipient is unavailable.");
        DirectMessage m=new DirectMessage(); m.setSender(actor); m.setRecipient(other); m.setContent(content); messages.save(m);
        return conversation(username,other.getId());
    }
    @Transactional(readOnly=true)
    public List<MessageView> unread(String username) {
        User actor=current(username);
        return messages.allForUser(actor.getId()).stream()
            .filter(m->m.getRecipient().getId().equals(actor.getId()) && m.getReadAt()==null)
            .limit(30).map(m->view(m,actor)).toList();
    }
    private MessageView view(DirectMessage m,User actor){return new MessageView(m.getId(),m.getSender().getId(),m.getSender().getFullName(),m.getRecipient().getId(),m.getContent(),m.getCreatedAt().toString(),m.getReadAt()==null?null:m.getReadAt().toString(),m.getSender().getId().equals(actor.getId()));}
    private Person person(User u){String matric=u.getStudent()==null?null:u.getStudent().getMatricNumber();String programme=u.getProgramme()==null?(u.getStudent()!=null&&u.getStudent().getProgramme()!=null?u.getStudent().getProgramme().getName():null):u.getProgramme().getName();String level=u.getLevel()==null?(u.getStudent()!=null&&u.getStudent().getLevel()!=null?u.getStudent().getLevel().getName():null):u.getLevel().getName();return new Person(u.getId(),u.getFullName(),u.getUsername(),u.getRole(),matric,programme,level);}
    private User current(String name){return users.findByUsername(name).orElseThrow(()->bad("Signed-in user not found."));}
    private IllegalArgumentException bad(String m){return new IllegalArgumentException(m);}
}