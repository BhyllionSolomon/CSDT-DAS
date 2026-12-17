package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.ProjectPeerMessagingService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/project-suite/peer-messages")
public class ProjectPeerMessagingController {
    private final ProjectPeerMessagingService service;
    public ProjectPeerMessagingController(ProjectPeerMessagingService service){this.service=service;}
    @GetMapping("/search")
    public List<ProjectPeerMessagingService.PeerDto> search(@RequestParam Long sessionId,
            @RequestParam String q, Authentication auth){return service.search(name(auth),sessionId,q);}
    @GetMapping("/{peerUserId}")
    public ProjectPeerMessagingService.ThreadView thread(@RequestParam Long sessionId,
            @PathVariable Long peerUserId, Authentication auth){return service.thread(name(auth),sessionId,peerUserId);}
    @PutMapping("/{id}")
    public ProjectPeerMessagingService.ThreadView edit(@PathVariable Long id, @RequestBody EditRequest request, Authentication auth) { return service.edit(name(auth), id, request == null ? null : request.content()); }
    public record EditRequest(String content) {}
    @PostMapping
    public ProjectPeerMessagingService.ThreadView send(@RequestBody ProjectPeerMessagingService.SendRequest req,
            Authentication auth){return service.send(name(auth),req);}
    private String name(Authentication a){
        if(a==null||!a.isAuthenticated()||"anonymousUser".equals(a.getPrincipal()))throw new IllegalArgumentException("Sign in is required.");
        return a.getName();
    }
}
