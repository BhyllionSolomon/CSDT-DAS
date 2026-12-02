package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.*;
import com.kdu.csdtdas.backend.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
@Transactional
public class FinalYearProjectSupervisionHoursService {
 private static final int TARGET_MINUTES=135*60;
 private final UserRepository users; private final ProjectSupervisionRepository supervisions;
 private final RegistrationClearanceService clearanceService;
 private final FinalYearProjectSupervisionActivityRepository activities;
 public FinalYearProjectSupervisionHoursService(UserRepository users,ProjectSupervisionRepository supervisions,
    RegistrationClearanceService clearanceService,FinalYearProjectSupervisionActivityRepository activities){
  this.users=users;this.supervisions=supervisions;this.clearanceService=clearanceService;this.activities=activities;
 }
 public Map<String,Object> log(String username,Long studentId,Map<String,Object> body){
  User supervisor=user(username);AcademicSession current=clearanceService.currentSession();
  if(current==null)throw new IllegalArgumentException("There is no current academic session.");
  ProjectSupervision p=supervisions.findForSession(current.getId()).stream()
    .filter(x->x.getStudent().getId().equals(studentId)&&x.getSupervisor().getId().equals(supervisor.getId())).findFirst()
    .orElseThrow(()->new SecurityException("You can log supervision only for a student currently assigned to you."));
  String category=String.valueOf(body.getOrDefault("category","")).trim();
  String notes=String.valueOf(body.getOrDefault("notes","")).trim();
  LocalDate date=LocalDate.parse(String.valueOf(body.get("activityDate")));
  int minutes=Integer.parseInt(String.valueOf(body.get("durationMinutes")));
  if(category.isBlank()||category.length()>60||notes.isBlank()||notes.length()>3000)throw new IllegalArgumentException("Provide the activity category and substantive supervision notes.");
  if(minutes<1||minutes>480)throw new IllegalArgumentException("A single supervision entry must be between 1 and 480 minutes.");
  if(date.isAfter(LocalDate.now()))throw new IllegalArgumentException("A supervision activity cannot be dated in the future.");
  FinalYearProjectSupervisionActivity a=new FinalYearProjectSupervisionActivity();a.setSupervision(p);a.setActivityDate(date);
  a.setCategory(category);a.setDurationMinutes(minutes);a.setNotes(notes);a.setLoggedBy(username);a.setStatus("PENDING");
  return activityView(activities.save(a));
 }
 @Transactional(readOnly=true)
 public Map<String,Object> dashboard(String username){
  User actor=user(username);boolean all=Set.of("HOD","ADMIN").contains(actor.getRole().toUpperCase(Locale.ROOT));
  AcademicSession current=clearanceService.currentSession();
  List<ProjectSupervision> assigned=current==null?List.of():supervisions.findForSession(current.getId()).stream()
    .filter(p->all||p.getSupervisor().getId().equals(actor.getId())).toList();
  Map<Long,Map<String,Object>> rows=new LinkedHashMap<>();int target=0,verified=0,pending=0;
  for(ProjectSupervision p:assigned){
   Long sid=p.getStudent().getId();Map<String,Object> row=rows.get(sid);
   if(row==null){row=new LinkedHashMap<>();row.put("studentId",sid);row.put("studentName",p.getStudent().getFullName());
    row.put("matricNumber",p.getStudent().getMatricNumber());row.put("supervisor",p.getSupervisor().getFullName());
    row.put("targetMinutes",TARGET_MINUTES);row.put("verifiedMinutes",0);row.put("pendingMinutes",0);rows.put(sid,row);target+=TARGET_MINUTES;}
   List<FinalYearProjectSupervisionActivity> items=activities.findBySupervisionIdOrderByActivityDateDesc(p.getId());
   int v=items.stream().filter(a->"VERIFIED".equals(a.getStatus())).mapToInt(FinalYearProjectSupervisionActivity::getDurationMinutes).sum();
   int q=items.stream().filter(a->"PENDING".equals(a.getStatus())).mapToInt(FinalYearProjectSupervisionActivity::getDurationMinutes).sum();
   row.put("verifiedMinutes",((Integer)row.get("verifiedMinutes"))+v);row.put("pendingMinutes",((Integer)row.get("pendingMinutes"))+q);
   verified+=v;pending+=q;
  }
  for(Map<String,Object> row:rows.values()){int v=(Integer)row.get("verifiedMinutes");row.put("deficitMinutes",Math.max(0,TARGET_MINUTES-v));row.put("completionPercent",Math.min(100,Math.round(v*1000f/TARGET_MINUTES)/10.0));row.put("belowMinimum",v<TARGET_MINUTES);}
  return Map.of("students",new ArrayList<>(rows.values()),"studentProjects",rows.size(),"aggregateTargetMinutes",target,
    "aggregateVerifiedMinutes",verified,"aggregatePendingMinutes",pending,"aggregateDeficitMinutes",Math.max(0,target-verified));
 }
 @Transactional(readOnly=true)
 public List<Map<String,Object>> pending(String username){
  requireHod(user(username));AcademicSession current=clearanceService.currentSession();
  if(current==null)return List.of();
  return activities.findByStatusAndSupervisionAcademicSessionIdOrderByActivityDateAsc("PENDING",current.getId())
    .stream().map(this::activityView).toList();
 }
 public Map<String,Object> decide(Long id,boolean approve,String note,String username){
  requireHod(user(username));FinalYearProjectSupervisionActivity a=activities.findById(id).orElseThrow(()->new IllegalArgumentException("Supervision entry not found."));
  if(!"PENDING".equals(a.getStatus()))throw new IllegalArgumentException("This supervision entry has already been decided.");
  if(!approve&&(note==null||note.isBlank()))throw new IllegalArgumentException("Give a reason when rejecting an entry.");
  a.setStatus(approve?"VERIFIED":"REJECTED");a.setVerifiedBy(username);a.setVerifiedAt(LocalDateTime.now());a.setDecisionNote(note==null?"":note.trim());
  return activityView(a);
 }
 private User user(String name){return users.findByUsername(name).orElseThrow(()->new IllegalArgumentException("User not found."));}
 private void requireHod(User u){if(!Set.of("HOD","ADMIN").contains(u.getRole().toUpperCase(Locale.ROOT)))throw new SecurityException("Only the HOD or Admin can verify supervision hours.");}
 private Map<String,Object> activityView(FinalYearProjectSupervisionActivity a){
  Map<String,Object> row=new LinkedHashMap<>();
  row.put("id",a.getId());row.put("studentId",a.getSupervision().getStudent().getId());
  row.put("studentName",a.getSupervision().getStudent().getFullName());row.put("matricNumber",a.getSupervision().getStudent().getMatricNumber());
  row.put("supervisor",a.getSupervision().getSupervisor().getFullName());row.put("activityDate",a.getActivityDate().toString());
  row.put("category",a.getCategory());row.put("durationMinutes",a.getDurationMinutes());row.put("notes",a.getNotes());
  row.put("status",a.getStatus());row.put("loggedBy",a.getLoggedBy());row.put("verifiedBy",a.getVerifiedBy()==null?"":a.getVerifiedBy());
  row.put("decisionNote",a.getDecisionNote()==null?"":a.getDecisionNote());return row;
 }
}