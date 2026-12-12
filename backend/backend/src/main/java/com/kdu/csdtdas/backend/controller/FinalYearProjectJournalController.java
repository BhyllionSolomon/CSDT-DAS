package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.FinalYearProjectJournalService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/final-year-project/journal")
public class FinalYearProjectJournalController {
 private final FinalYearProjectJournalService service;
 public FinalYearProjectJournalController(FinalYearProjectJournalService service){this.service=service;}
 @GetMapping("/mine") public Map<String,Object> mine(Authentication a){return service.mine(name(a));}
 @PostMapping("/sessions/start") public Map<String,Object> start(@RequestBody Map<String,String> body,Authentication a){return service.start(name(a),body.get("category"),body.get("task"));}
 @PostMapping("/sessions/{id}/pause") public Map<String,Object> pause(@PathVariable Long id,Authentication a){return service.pause(name(a),id);}
 @PostMapping("/sessions/{id}/resume") public Map<String,Object> resume(@PathVariable Long id,Authentication a){return service.resume(name(a),id);}
 @PostMapping("/sessions/{id}/heartbeat") public Map<String,Object> heartbeat(@PathVariable Long id,Authentication a){return service.heartbeat(name(a),id);}
 @PostMapping("/sessions/{id}/end") public Map<String,Object> end(@PathVariable Long id,Authentication a){return service.end(name(a),id);}
 @PostMapping("/sessions/{id}/entries") public Map<String,Object> entry(@PathVariable Long id,@RequestBody Map<String,String> body,Authentication a){return service.addEntry(name(a),id,body);}
 private String name(Authentication a){if(a==null||!a.isAuthenticated()||"anonymousUser".equals(a.getPrincipal()))throw new IllegalArgumentException("Sign in is required.");return a.getName();}
}