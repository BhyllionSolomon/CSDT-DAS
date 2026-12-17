package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.ProjectGroupMessagingService;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/project-suite/group")
public class ProjectGroupMessagingController {
    private final ProjectGroupMessagingService service;
    public ProjectGroupMessagingController(ProjectGroupMessagingService service){this.service=service;}
    @GetMapping
    public ProjectGroupMessagingService.GroupView group(@RequestParam Long sessionId, Authentication auth){return service.group(name(auth),sessionId);}
    @PutMapping("/messages/{id}")
    public ProjectGroupMessagingService.GroupView edit(@PathVariable Long id, @RequestBody EditRequest request, Authentication auth){return service.edit(name(auth),id,request==null?null:request.content());}
    public record EditRequest(String content) {}
    @PostMapping(consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public ProjectGroupMessagingService.GroupView send(@RequestParam Long sessionId,@RequestParam(required=false) String content,
            @RequestPart(required=false) MultipartFile file, Authentication auth){return service.send(name(auth),sessionId,content,file);}
    @GetMapping("/messages/{id}/attachment")
    public ResponseEntity<ByteArrayResource> attachment(@PathVariable Long id, Authentication auth){
        var a=service.attachment(name(auth),id);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(a.type()))
            .header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(a.name()).build().toString())
            .body(new ByteArrayResource(a.data()));
    }
    private String name(Authentication auth){if(auth==null||!auth.isAuthenticated()||"anonymousUser".equals(auth.getPrincipal()))throw new IllegalArgumentException("You must be signed in.");return auth.getName();}
}