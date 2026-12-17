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
public class ProjectStudentMessagingService {
    private final UserRepository users;
    private final ProjectSupervisionRepository supervisions;
    private final ProjectStudentMessageRepository messages;
    private final ProjectStudentMessageAttachmentRepository attachments;
    private final WebPushNotificationService pushNotifications;
    public ProjectStudentMessagingService(UserRepository users, ProjectSupervisionRepository supervisions,
            ProjectStudentMessageRepository messages, ProjectStudentMessageAttachmentRepository attachments,
            WebPushNotificationService pushNotifications) {
        this.users=users; this.supervisions=supervisions; this.messages=messages; this.attachments=attachments;
        this.pushNotifications=pushNotifications;
    }
    public record MessageDto(Long id, Long senderId, String sender, Long recipientId, String content,
            String createdAt, String editedAt, String readAt, String attachmentName, String attachmentType, boolean mine) {}
    public record MessageNotification(Long id, Long sessionId, Long senderId, Long studentUserId, String sender, String recipient, String content, String createdAt, boolean unread) {}
    public record ThreadView(Long sessionId, Long studentUserId, String student, Long supervisorId, String supervisor, List<MessageDto> messages) {}
    public record Attachment(String name, String type, byte[] data) {}

    @Transactional(readOnly = true)
    public List<MessageNotification> unreadMessages(String username) {
        User actor=user(username); List<MessageNotification> pending=new java.util.ArrayList<>(); java.util.Set<Long> checkedThreads=new java.util.HashSet<>();
        for(ProjectStudentMessage message:messages.findByRecipient_IdOrderByCreatedAtDesc(actor.getId())){
            Long supervisionId=message.getSupervision().getId(); if(!checkedThreads.add(supervisionId)) continue;
            ProjectStudentMessage latest=messages.findFirstBySupervision_IdOrderByCreatedAtDesc(supervisionId);
            if(latest==null||latest.getSender().getId().equals(actor.getId())) continue;
            Long studentUserId=message.getSender().getStudent()!=null?message.getSender().getId():message.getRecipient().getId();
            pending.add(new MessageNotification(message.getId(),message.getAcademicSession().getId(),message.getSender().getId(),studentUserId,
                message.getSender().getFullName(),actor.getFullName(),message.getContent(),message.getCreatedAt()==null?null:message.getCreatedAt().toString(),message.getReadAt()==null));
            if(pending.size()==20) break;
        } return pending;
    }
    public ThreadView studentThread(String username, Long sessionId) {
        User actor=user(username); if(actor.getStudent()==null) throw bad("Complete student registration with your matric number and Level Adviser activation code first.");
        ProjectSupervision p=supervisionForStudent(actor.getStudent().getId(),sessionId); return thread(actor,p,actor);
    }
    public ThreadView supervisorThread(String username, Long sessionId, Long studentUserId) {
        User actor=user(username); User student=users.findById(studentUserId).orElseThrow(()->bad("Student account not found."));
        if(student.getStudent()==null) throw bad("This student has not completed activation-code registration yet.");
        ProjectSupervision p=supervisionForStudent(student.getStudent().getId(),sessionId);
        if(!p.getSupervisor().getId().equals(actor.getId())) throw bad("You can only view messages with students assigned to you.");
        return thread(actor,p,student);
    }
    public ThreadView edit(String username, Long messageId, String content) {
        User actor=user(username);
        ProjectStudentMessage message=messages.findById(messageId).orElseThrow(()->bad("Message not found."));
        if(!message.getSender().getId().equals(actor.getId())) throw new org.springframework.security.access.AccessDeniedException("You can edit only messages you sent.");
        String revised=content==null?"":content.trim();
        if(revised.isBlank()||revised.length()>2000) throw bad("Edited message must contain 1 to 2,000 characters.");
        message.setContent(revised); message.setEditedAt(LocalDateTime.now()); messages.save(message);
        User student=message.getSender().getStudent()!=null?message.getSender():message.getRecipient();
        return thread(actor,message.getSupervision(),student);
    }

    public ThreadView send(String username, Long sessionId, Long studentUserId, String content, MultipartFile file) {
        User actor=user(username); if(sessionId==null) throw bad("Select an academic session.");
        String text=content==null?"":content.trim();
        if(text.length()>2000) throw bad("Messages must not exceed 2,000 characters.");
        if(text.isBlank()&&(file==null||file.isEmpty())) throw bad("Write a message or attach a file.");
        ProjectSupervision p; User student; boolean isStudent=actor.getStudent()!=null;
        if(isStudent){
            student=actor; p=supervisionForStudent(actor.getStudent().getId(),sessionId);
            if(studentUserId!=null&&!studentUserId.equals(actor.getId())) throw bad("You can only message your own supervisor.");
        }else{
            if(studentUserId==null) throw bad("Select a student.");
            student=users.findById(studentUserId).orElseThrow(()->bad("Student account not found."));
            if(student.getStudent()==null) throw bad("This student has not completed activation-code registration yet.");
            p=supervisionForStudent(student.getStudent().getId(),sessionId);
            if(!p.getSupervisor().getId().equals(actor.getId())) throw bad("You can only message your own assigned supervisees.");
        }
        ProjectStudentMessage message=new ProjectStudentMessage(); message.setAcademicSession(p.getAcademicSession()); message.setSupervision(p);
        message.setSender(actor); message.setRecipient(isStudent?p.getSupervisor():student); message.setContent(text.isBlank()?"":text);
        byte[] bytes=null;
        if(file!=null&&!file.isEmpty()){
            String name=file.getOriginalFilename()==null?"":file.getOriginalFilename(), lower=name.toLowerCase(Locale.ROOT), type;
            if(lower.endsWith(".pdf")) type="application/pdf";
            else if(lower.endsWith(".doc")) type="application/msword";
            else if(lower.endsWith(".docx")) type="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            else throw bad("Attach a PDF or Word document (.pdf, .doc or .docx).");
            if(file.getSize()>5L*1024*1024) throw bad("Attachments must not exceed 5 MB.");
            try{bytes=file.getBytes();}catch(IOException e){throw bad("The attachment could not be read.");}
            message.setAttachmentName(name.replace("/","_").replace(String.valueOf((char)92),"_").replace(String.valueOf((char)13),"_").replace(String.valueOf((char)10),"_"));
            message.setAttachmentType(type);
        }
        messages.save(message); if(bytes!=null) attachments.save(new ProjectStudentMessageAttachment(message,bytes));
        User recipient = message.getRecipient();
        String target = isStudent
            ? "/my-project-students?openMessagesFor=" + actor.getId() + "&sessionId=" + sessionId
            : "/my-project?openMessages=1";
        pushNotifications.notifyUser(recipient.getId(), actor.getFullName(), message.getId(), target);
        return thread(actor,p,student);
    }
    @Transactional(readOnly = true)
    public Attachment attachment(String username, Long messageId) {
        User actor=user(username); ProjectStudentMessage message=messages.findById(messageId).orElseThrow(()->bad("Attachment not found."));
        if(!message.getSender().getId().equals(actor.getId())&&!message.getRecipient().getId().equals(actor.getId()))
            throw bad("You are not a participant in this private conversation.");
        byte[] data=attachments.findByMessage_Id(messageId).map(ProjectStudentMessageAttachment::getData).orElseThrow(()->bad("This message has no attachment."));
        return new Attachment(message.getAttachmentName(),message.getAttachmentType(),data);
    }
    private ThreadView thread(User viewer, ProjectSupervision p, User student) {
        List<ProjectStudentMessage> rows=messages.findBySupervision_IdOrderByCreatedAtAsc(p.getId()); LocalDateTime now=LocalDateTime.now();
        for(ProjectStudentMessage m:rows) if(m.getRecipient().getId().equals(viewer.getId())&&m.getReadAt()==null) m.setReadAt(now);
        return new ThreadView(p.getAcademicSession().getId(),student.getId(),student.getFullName(),p.getSupervisor().getId(),p.getSupervisor().getFullName(),
            rows.stream().map(m->new MessageDto(m.getId(),m.getSender().getId(),m.getSender().getFullName(),m.getRecipient().getId(),m.getContent(),
                m.getCreatedAt().toString(),m.getEditedAt()==null?null:m.getEditedAt().toString(),m.getReadAt()==null?null:m.getReadAt().toString(),m.getAttachmentName(),m.getAttachmentType(),m.getSender().getId().equals(viewer.getId()))).toList());
    }
    private ProjectSupervision supervisionForStudent(Long studentId, Long sessionId) {
        return supervisions.findForStudent(studentId).stream().filter(p->p.getAcademicSession().getId().equals(sessionId))
            .findFirst().orElseThrow(()->bad("No project supervision exists for this student in the selected session."));
    }
    private User user(String username){return users.findByUsername(username).orElseThrow(()->bad("User not found."));}
    private IllegalArgumentException bad(String message){return new IllegalArgumentException(message);}
}