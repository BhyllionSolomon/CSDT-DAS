package com.kdu.csdtdas.backend.controller;

import com.kdu.csdtdas.backend.service.FinalYearProjectSupervisionHoursService;
import com.kdu.csdtdas.backend.service.FinalYearProjectJournalService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.Map;
import java.util.List;

@RestController
@RequestMapping("/api/final-year-project/supervision")
public class FinalYearProjectSupervisionHoursController {
 private final FinalYearProjectSupervisionHoursService service;
 private final FinalYearProjectJournalService journalService;
 public FinalYearProjectSupervisionHoursController(FinalYearProjectSupervisionHoursService service,FinalYearProjectJournalService journalService){
  this.service=service;this.journalService=journalService;
 }
 @GetMapping("/dashboard") public Map<String,Object> dashboard(Authentication a){return service.dashboard(name(a));}
 @PostMapping("/{studentId}/activities") public Map<String,Object> log(@PathVariable Long studentId,@RequestBody Map<String,Object> body,Authentication a){return service.log(name(a),studentId,body);}
 @GetMapping("/pending") public List<Map<String,Object>> pending(Authentication a){return service.pending(name(a));}
 @GetMapping("/students/{studentId}/journal") public Map<String,Object> journal(@PathVariable Long studentId,Authentication a){
  return journalService.supervisorJournal(name(a),studentId);
 }
 @PostMapping("/activities/{id}/decision") public Map<String,Object> decide(@PathVariable Long id,@RequestBody Map<String,Object> body,Authentication a){
  boolean approve=Boolean.parseBoolean(String.valueOf(body.get("approve")));
  return service.decide(id,approve,(String)body.get("note"),name(a));
 }
 private String name(Authentication a){if(a==null||!a.isAuthenticated()||"anonymousUser".equals(a.getPrincipal()))throw new IllegalArgumentException("Sign in is required.");return a.getName();}
}