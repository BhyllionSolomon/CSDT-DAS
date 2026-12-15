package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.DirectMessagingService;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/messages/direct")
public class DirectMessagingController {
    private final DirectMessagingService service;
    public DirectMessagingController(DirectMessagingService service){this.service=service;}
    @GetMapping("/search")
    public Object search(@RequestParam String q, Authentication auth){return service.search(auth.getName(),q);}
    @GetMapping("/unread")
    public Object unread(Authentication auth){return service.unread(auth.getName());}
    @GetMapping("/inbox")
    public Object inbox(Authentication auth){return service.inbox(auth.getName());}
    @GetMapping("/{recipientId}/typing")
    public Object typingStatus(@PathVariable Long recipientId, Authentication auth){return service.typingStatus(auth.getName(),recipientId);}
    @PostMapping("/{recipientId}/typing")
    public Object setTyping(@PathVariable Long recipientId,@RequestBody TypingRequest request,Authentication auth){
        return service.setTyping(auth.getName(),recipientId,request != null && Boolean.TRUE.equals(request.typing()));
    }
    public record TypingRequest(Boolean typing) {}
    @GetMapping("/{recipientId}")
    public Object conversation(@PathVariable Long recipientId,Authentication auth){return service.conversation(auth.getName(),recipientId);}
    public record EditRequest(String content) {}
    @PutMapping("/{messageId}")
    public Object edit(@PathVariable Long messageId, @RequestBody EditRequest request, Authentication auth) {
        return service.edit(auth.getName(), messageId, request == null ? null : request.content());
    }
    @PostMapping
    public Object send(@RequestBody DirectMessagingService.SendRequest request,Authentication auth){return service.send(auth.getName(),request);}
    @PostMapping(value="/{recipientId}/attachment",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public Object sendAttachment(@PathVariable Long recipientId,@RequestParam(required=false) String content,
            @RequestPart("file") MultipartFile file,Authentication auth){
        return service.sendAttachment(auth.getName(),recipientId,content,file);
    }
    @GetMapping("/attachments/{attachmentId}")
    public ResponseEntity<ByteArrayResource> attachment(@PathVariable Long attachmentId,Authentication auth){
        var a=service.attachment(auth.getName(),attachmentId);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(a.type()))
            .header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(a.name()).build().toString())
            .body(new ByteArrayResource(a.data()));
    }
}