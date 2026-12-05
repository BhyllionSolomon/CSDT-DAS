package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.DirectMessagingService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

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
    @GetMapping("/{recipientId}")
    public Object conversation(@PathVariable Long recipientId,Authentication auth){return service.conversation(auth.getName(),recipientId);}
    @PostMapping
    public Object send(@RequestBody DirectMessagingService.SendRequest request,Authentication auth){return service.send(auth.getName(),request);}
}