package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.DirectMessage;
import com.kdu.csdtdas.backend.entity.DirectMessageAttachment;
import com.kdu.csdtdas.backend.entity.User;
import com.kdu.csdtdas.backend.repository.DirectMessageAttachmentRepository;
import com.kdu.csdtdas.backend.repository.DirectMessageRepository;
import com.kdu.csdtdas.backend.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
@Transactional
public class DirectMessagingService {
    private static final ConcurrentHashMap<String, Long> TYPING_ACTIVITY = new ConcurrentHashMap<>();
    private static final long TYPING_TTL_MILLIS = 5_000L;
    private static final long MAX_ATTACHMENT_BYTES = 5L * 1024 * 1024;
    private static final Map<String,String> ALLOWED_TYPES = Map.of(
        ".pdf","application/pdf",
        ".doc","application/msword",
        ".docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    private final UserRepository users;
    private final DirectMessageRepository messages;
    private final DirectMessageAttachmentRepository attachments;
    private final WebPushNotificationService pushNotifications;
    public DirectMessagingService(UserRepository users, DirectMessageRepository messages, DirectMessageAttachmentRepository attachments, WebPushNotificationService pushNotifications) {
        this.users=users; this.messages=messages; this.attachments=attachments; this.pushNotifications=pushNotifications;
    }
    public record Person(Long id, String fullName, String username, String role, String matricNumber, String programme, String level) {}
    public record AttachmentView(Long id, String name, String type, long size) {}
    public record MessageView(Long id, Long senderId, String sender, Long recipientId, String content, String createdAt, String editedAt, String readAt, boolean mine, AttachmentView attachment) {}
    public record ThreadView(Person person, List<MessageView> messages) {}
    public record InboxView(Person person, String lastMessage, String lastMessageAt, boolean lastMessageMine, String lastMessageReadAt, long unreadCount) {}
    public record SendRequest(Long recipientId, String content) {}
    public record Attachment(String name, String type, byte[] data) {}
    public record TypingView(boolean typing, String name) {}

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
            String preview=latest.getContent()==null||latest.getContent().isBlank()?(latest.getAttachmentName()==null?"Attachment": "📎 "+latest.getAttachmentName()):latest.getContent();
            result.add(new InboxView(person(other),preview,latest.getCreatedAt().toString(),
                latest.getSender().getId().equals(actor.getId()),latest.getReadAt()==null?null:latest.getReadAt().toString(),unread));
        }
        return result;
    }

    public TypingView setTyping(String username, Long recipientId, boolean typing) {
        User actor = current(username);
        User other = activeRecipient(actor, recipientId);
        String key = recipientId + ":" + actor.getId();
        if (typing) TYPING_ACTIVITY.put(key, System.currentTimeMillis());
        else TYPING_ACTIVITY.remove(key);
        return typingStatusFor(actor, other);
    }

    @Transactional(readOnly=true)
    public TypingView typingStatus(String username, Long recipientId) {
        User actor = current(username);
        User other = activeRecipient(actor, recipientId);
        return typingStatusFor(actor, other);
    }

    private TypingView typingStatusFor(User actor, User other) {
        long now = System.currentTimeMillis();
        TYPING_ACTIVITY.entrySet().removeIf(e -> now - e.getValue() > TYPING_TTL_MILLIS);
        Long last = TYPING_ACTIVITY.get(actor.getId() + ":" + other.getId());
        return new TypingView(last != null && now - last <= TYPING_TTL_MILLIS, other.getFullName());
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
        User other=activeRecipient(actor,request.recipientId());
        DirectMessage m=new DirectMessage(); m.setSender(actor); m.setRecipient(other); m.setContent(content); messages.save(m);
        if (content.startsWith("You missed an audio call") || content.startsWith("You missed a video call")) {
            String mode = content.startsWith("You missed an audio call") ? "AUDIO" : "VIDEO";
            pushNotifications.notifyMissedCall(other.getId(), actor.getFullName(), m.getId(), mode);
        } else {
            pushNotifications.notifyUser(other.getId(), actor.getFullName(), m.getId());
        }
        return conversation(username,other.getId());
    }
    public ThreadView edit(String username, Long messageId, String content) {
        User actor = current(username);
        DirectMessage message = messages.findById(messageId).orElseThrow(() -> bad("Message not found."));
        if (!message.getSender().getId().equals(actor.getId())) {
            throw new org.springframework.security.access.AccessDeniedException("You can edit only messages you sent.");
        }
        String revised = content == null ? "" : content.trim();
        if (revised.isBlank() || revised.length() > 2000) {
            throw bad("Edited message must contain 1 to 2,000 characters.");
        }
        message.setContent(revised);
        message.setEditedAt(LocalDateTime.now());
        messages.save(message);
        return conversation(username, message.getRecipient().getId());
    }

    public ThreadView sendAttachment(String username, Long recipientId, String content, MultipartFile file) {
        User actor=current(username);
        if(recipientId==null) throw bad("Select a recipient.");
        User other=activeRecipient(actor,recipientId);
        String message=content==null?"":content.trim();
        if(message.length()>2000) throw bad("Message must not exceed 2,000 characters.");
        if(file==null||file.isEmpty()) throw bad("Choose a PDF, DOC or DOCX file.");
        if(file.getSize()>MAX_ATTACHMENT_BYTES) throw bad("Each attachment must not exceed 5 MB.");
        String original=file.getOriginalFilename()==null?"attachment":file.getOriginalFilename();
        String lower=original.toLowerCase(Locale.ROOT);
        String extension=ALLOWED_TYPES.keySet().stream().filter(lower::endsWith).findFirst()
            .orElseThrow(()->bad("Only PDF, DOC and DOCX files are allowed."));
        String safeName=original.replaceAll("[\\\\/\\r\\n\\u0000]","_");
        String type=ALLOWED_TYPES.get(extension);
        try {
            byte[] data=file.getBytes();
            if(data.length==0) throw bad("The selected file is empty.");
            if(extension.equals(".pdf") && !(data.length>=5 && data[0]=='%' && data[1]=='P' && data[2]=='D' && data[3]=='F' && data[4]=='-'))
                throw bad("The file content does not appear to be a valid PDF.");
            if(extension.equals(".docx") && !(data.length>=4 && data[0]=='P' && data[1]=='K'))
                throw bad("The file content does not appear to be a valid DOCX document.");
            if(extension.equals(".doc") && !(data.length>=8 && (data[0]&255)==0xD0 && (data[1]&255)==0xCF && (data[2]&255)==0x11 && (data[3]&255)==0xE0))
                throw bad("The file content does not appear to be a valid DOC document.");
            DirectMessage m=new DirectMessage(); m.setSender(actor); m.setRecipient(other); m.setContent(message);
            m.setAttachmentName(safeName); m.setAttachmentType(type); m.setAttachmentSize((long)data.length);
            messages.save(m); attachments.save(new DirectMessageAttachment(m,data));
            pushNotifications.notifyUser(other.getId(), actor.getFullName(), m.getId());
        } catch(IOException e) { throw bad("The attachment could not be read."); }
        return conversation(username,other.getId());
    }
    @Transactional(readOnly=true)
    public Attachment attachment(String username, Long attachmentId) {
        User actor=current(username);
        DirectMessageAttachment a=attachments.findById(attachmentId).orElseThrow(()->bad("Attachment not found."));
        DirectMessage m=a.getMessage();
        if(!m.getSender().getId().equals(actor.getId())&&!m.getRecipient().getId().equals(actor.getId()))
            throw new org.springframework.security.access.AccessDeniedException("You are not a participant in this conversation.");
        return new Attachment(m.getAttachmentName(),m.getAttachmentType(),a.getData());
    }
    @Transactional(readOnly=true)
    public List<MessageView> unread(String username) {
        User actor=current(username);
        return messages.allForUser(actor.getId()).stream()
            .filter(m->m.getRecipient().getId().equals(actor.getId()) && m.getReadAt()==null)
            .limit(30).map(m->view(m,actor)).toList();
    }
    private User activeRecipient(User actor,Long id) {
        User other=users.findById(id).orElseThrow(()->bad("Recipient not found."));
        if(actor.getId().equals(other.getId()) || !Boolean.TRUE.equals(other.getActive())) throw bad("This recipient is unavailable.");
        return other;
    }
    private MessageView view(DirectMessage m,User actor){
        AttachmentView a=m.getAttachmentName()==null?null:attachments.findAttachmentIdByMessageId(m.getId())
            .map(id->new AttachmentView(id,m.getAttachmentName(),m.getAttachmentType(),m.getAttachmentSize()==null?0:m.getAttachmentSize()))
            .orElse(null);
        return new MessageView(m.getId(),m.getSender().getId(),m.getSender().getFullName(),m.getRecipient().getId(),m.getContent(),m.getCreatedAt().toString(),m.getEditedAt()==null?null:m.getEditedAt().toString(),m.getReadAt()==null?null:m.getReadAt().toString(),m.getSender().getId().equals(actor.getId()),a);
    }
    private Person person(User u){String matric=u.getStudent()==null?null:u.getStudent().getMatricNumber();String programme=u.getProgramme()==null?(u.getStudent()!=null&&u.getStudent().getProgramme()!=null?u.getStudent().getProgramme().getName():null):u.getProgramme().getName();String level=u.getLevel()==null?(u.getStudent()!=null&&u.getStudent().getLevel()!=null?u.getStudent().getLevel().getName():null):u.getLevel().getName();return new Person(u.getId(),u.getFullName(),u.getUsername(),u.getRole(),matric,programme,level);}
    private User current(String name){return users.findByUsername(name).orElseThrow(()->bad("Signed-in user not found."));}
    private IllegalArgumentException bad(String m){return new IllegalArgumentException(m);}
}