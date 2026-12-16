package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.entity.*;
import com.kdu.csdtdas.backend.repository.*;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping("/api/project-co-supervision/group")
public class ProjectCoSupervisionGroupController {
 private final UserRepository users; private final ProjectCoSupervisionRepository relationships; private final ProjectCoSupervisionMessageRepository messages;
 public ProjectCoSupervisionGroupController(UserRepository u,ProjectCoSupervisionRepository r,ProjectCoSupervisionMessageRepository m){users=u;relationships=r;messages=m;}
 public record MessageDto(Long id,Long senderId,String sender,String content,String createdAt,String editedAt,String attachmentName,boolean mine){}
 public record GroupDto(Long relationshipId,String session,String supervisor,List<String> members,List<MessageDto> messages){}
 public record EditRequest(String content){}
 private User actor(Authentication a){if(a==null||!a.isAuthenticated()||"anonymousUser".equals(a.getPrincipal()))throw new IllegalArgumentException("Sign in to access this co-supervision group.");return users.findByUsername(a.getName()).orElseThrow(()->new IllegalArgumentException("User not found."));}
 private ProjectCoSupervision relationship(User u,Long id){ProjectCoSupervision r=relationships.findById(id).filter(x->x.getRedeemedAt()!=null && (u.getId().equals(x.getCoSupervisor().getId()) || (u.getStudent()!=null && u.getStudent().getId().equals(x.getStudent().getId())))).orElseThrow(()->new org.springframework.security.access.AccessDeniedException("You are not a member of this co-supervision group."));return r;}
 private MessageDto dto(ProjectCoSupervisionMessage m,User u){return new MessageDto(m.getId(),m.getSender().getId(),m.getSender().getFullName(),m.getContent(),m.getCreatedAt().toString(),m.getEditedAt()==null?null:m.getEditedAt().toString(),m.getAttachmentName(),m.getSender().getId().equals(u.getId()));}
 @GetMapping @Transactional(readOnly=true) public GroupDto get(@RequestParam Long relationshipId,Authentication a){User u=actor(a);ProjectCoSupervision r=relationship(u,relationshipId);return new GroupDto(r.getId(),r.getAcademicSession().getName(),r.getCoSupervisor().getFullName(),List.of(r.getStudent().getFullName()),messages.findByCoSupervision_IdOrderByCreatedAtAsc(r.getId()).stream().map(m->dto(m,u)).toList());}
 @PostMapping(consumes=MediaType.MULTIPART_FORM_DATA_VALUE) @Transactional public GroupDto send(@RequestParam Long relationshipId,@RequestParam(required=false) String content,@RequestPart(required=false) MultipartFile file,Authentication a)throws IOException{User u=actor(a);ProjectCoSupervision r=relationship(u,relationshipId);String text=content==null?"":content.trim();if(text.length()>2000)throw new IllegalArgumentException("Messages must not exceed 2,000 characters.");if(text.isBlank()&&(file==null||file.isEmpty()))throw new IllegalArgumentException("Write a message or attach a Word document.");ProjectCoSupervisionMessage m=new ProjectCoSupervisionMessage();m.setCoSupervision(r);m.setSender(u);m.setContent(text);if(file!=null&&!file.isEmpty()){String n=file.getOriginalFilename()==null?"document.docx":file.getOriginalFilename();String l=n.toLowerCase(Locale.ROOT);if(!(l.endsWith(".doc")||l.endsWith(".docx")))throw new IllegalArgumentException("Only Word documents (.doc or .docx) are allowed.");if(file.getSize()>5L*1024*1024)throw new IllegalArgumentException("The Word document must not exceed 5 MB.");m.setAttachmentName(n.replaceAll("[\\\\/\\r\\n]","_"));m.setAttachmentType(l.endsWith(".docx")?"application/vnd.openxmlformats-officedocument.wordprocessingml.document":"application/msword");m.setAttachmentData(file.getBytes());}messages.save(m);return get(r.getId(),a);}
 @PutMapping("/messages/{id}") @Transactional public GroupDto edit(@PathVariable Long id,@RequestBody EditRequest req,Authentication a){User u=actor(a);ProjectCoSupervisionMessage m=messages.findById(id).orElseThrow(()->new IllegalArgumentException("Message not found."));relationship(u,m.getCoSupervision().getId());if(!m.getSender().getId().equals(u.getId()))throw new org.springframework.security.access.AccessDeniedException("You can edit only messages you sent.");String c=req==null||req.content()==null?"":req.content().trim();if(c.isBlank()||c.length()>2000)throw new IllegalArgumentException("Edited message must contain 1 to 2,000 characters.");m.setContent(c);m.setEditedAt(LocalDateTime.now());return get(m.getCoSupervision().getId(),a);}
 @GetMapping("/messages/{id}/attachment") @Transactional(readOnly=true) public ResponseEntity<byte[]> attachment(@PathVariable Long id,Authentication a){User u=actor(a);ProjectCoSupervisionMessage m=messages.findById(id).orElseThrow(()->new IllegalArgumentException("Attachment not found."));relationship(u,m.getCoSupervision().getId());if(m.getAttachmentData()==null)throw new IllegalArgumentException("This message has no attachment.");return ResponseEntity.ok().contentType(MediaType.parseMediaType(m.getAttachmentType())).header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(m.getAttachmentName()).build().toString()).body(m.getAttachmentData());}
}