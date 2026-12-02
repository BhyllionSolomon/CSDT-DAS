package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.FinalYearProjectAccessService;
import org.springframework.http.MediaType;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/final-year-project/access")
public class FinalYearProjectAccessController {
    private final FinalYearProjectAccessService service;
    public FinalYearProjectAccessController(FinalYearProjectAccessService service){this.service=service;}

    @GetMapping("/mine") public Map<String,Object> mine(Authentication a){return service.mine(name(a));}
    @PostMapping(value="/submit",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String,Object> submit(@RequestPart("evidence") List<MultipartFile> evidence,Authentication a){return service.submit(name(a),evidence);}
    @GetMapping("/eligible") public List<Map<String,Object>> eligible(Authentication a){return service.eligibleStudents(name(a));}
    @PostMapping("/{studentId}/enrol") public Map<String,Object> enrol(@PathVariable Long studentId,Authentication a){return service.enrol(studentId,name(a));}
    @GetMapping("/review") public List<Map<String,Object>> queue(Authentication a){return service.reviewQueue(name(a));}
    @GetMapping("/{studentId}/evidence") public List<Map<String,Object>> evidence(@PathVariable Long studentId,Authentication a){return service.evidence(studentId,name(a));}
    @GetMapping("/{studentId}/evidence/{evidenceId}/download")
    public ResponseEntity<byte[]> download(@PathVariable Long studentId,@PathVariable Long evidenceId,Authentication a){
        var file=service.downloadEvidence(studentId,evidenceId,name(a));
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(file.contentType()))
            .header(HttpHeaders.CONTENT_DISPOSITION,"inline; filename=\\""+file.fileName().replace("\\","").replace("\\"","")+"\\"")
            .body(file.bytes());
    }
    @PostMapping("/{studentId}/approve-project") public Map<String,Object> approve(@PathVariable Long studentId,Authentication a){return service.approveProject(studentId,name(a));}
    @PostMapping("/{studentId}/reject-project") public Map<String,Object> reject(@PathVariable Long studentId,@RequestBody Map<String,String> body,Authentication a){return service.rejectProject(studentId,body.get("reason"),name(a));}
    @PostMapping("/{studentId}/clear-payment") public Map<String,Object> clear(@PathVariable Long studentId,Authentication a){return service.clearPayment(studentId,name(a));}
    private String name(Authentication a){if(a==null||!a.isAuthenticated()||"anonymousUser".equals(a.getPrincipal()))throw new IllegalArgumentException("Sign in is required.");return a.getName();}
}