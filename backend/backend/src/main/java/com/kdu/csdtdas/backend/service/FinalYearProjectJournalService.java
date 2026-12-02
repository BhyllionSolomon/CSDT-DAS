package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.*;
import com.kdu.csdtdas.backend.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;

@Service
@Transactional
public class FinalYearProjectJournalService {
 private final UserRepository users;
 private final FinalYearProjectAccessRepository access;
 private final ProjectSupervisionRepository supervision;
 private final RegistrationClearanceService clearanceService;
 private final FinalYearProjectWorkSessionRepository sessions;
 private final FinalYearProjectJournalEntryRepository entries;
 public FinalYearProjectJournalService(UserRepository users,FinalYearProjectAccessRepository access,
   ProjectSupervisionRepository supervision,RegistrationClearanceService clearanceService,
   FinalYearProjectWorkSessionRepository sessions,FinalYearProjectJournalEntryRepository entries){
  this.users=users;this.access=access;this.supervision=supervision;this.clearanceService=clearanceService;this.sessions=sessions;this.entries=entries;
 }
 public Map<String,Object> start(String username,String category,String task){
  Student student=eligibleStudent(username);
  if(category==null||category.isBlank()||category.length()>40||task==null||task.isBlank()||task.length()>300)
   throw new IllegalArgumentException("Choose a work category and describe the task (maximum 300 characters).");
  if(sessions.existsByStudentIdAndStatus(student.getId(),"ACTIVE"))
   throw new IllegalArgumentException("End or pause your current active session before starting another.");
  FinalYearProjectWorkSession s=new FinalYearProjectWorkSession();s.setStudent(student);s.setCategory(category.trim());
  s.setTask(task.trim());s.setStatus("ACTIVE");s.setStartedAt(LocalDateTime.now());s.setLastResumedAt(LocalDateTime.now());s.setLastHeartbeatAt(LocalDateTime.now());
  return sessionView(sessions.save(s));
 }
 public Map<String,Object> pause(String username,Long id){FinalYearProjectWorkSession s=owned(username,id);requireStatus(s,"ACTIVE");
  s.setActiveSeconds(s.getActiveSeconds()+countableSeconds(s,LocalDateTime.now()));
  s.setLastResumedAt(null);s.setLastHeartbeatAt(null);s.setStatus("PAUSED");return sessionView(s);}
 public Map<String,Object> resume(String username,Long id){Student st=eligibleStudent(username);FinalYearProjectWorkSession s=owned(username,id);
  requireStatus(s,"PAUSED");if(sessions.existsByStudentIdAndStatus(st.getId(),"ACTIVE"))throw new IllegalArgumentException("Another work session is already active.");
  s.setLastResumedAt(LocalDateTime.now());s.setLastHeartbeatAt(LocalDateTime.now());s.setStatus("ACTIVE");return sessionView(s);}
 public Map<String,Object> end(String username,Long id){FinalYearProjectWorkSession s=owned(username,id);requireStatus(s,"ACTIVE");
  LocalDateTime now=LocalDateTime.now();s.setActiveSeconds(s.getActiveSeconds()+countableSeconds(s,now));
  s.setLastResumedAt(null);s.setLastHeartbeatAt(null);s.setEndedAt(now);s.setStatus("COMPLETED");return sessionView(s);}
 public Map<String,Object> heartbeat(String username,Long id){
  FinalYearProjectWorkSession s=owned(username,id);requireStatus(s,"ACTIVE");
  LocalDateTime now=LocalDateTime.now();
  if(s.getLastHeartbeatAt()==null || s.getLastHeartbeatAt().isBefore(now.minusSeconds(60))){
   s.setActiveSeconds(s.getActiveSeconds()+countableSeconds(s,now));
   s.setLastResumedAt(now);
  }
  s.setLastHeartbeatAt(now);
  return sessionView(s);
 }
 public Map<String,Object> addEntry(String username,Long sessionId,Map<String,String> body){
  FinalYearProjectWorkSession s=owned(username,sessionId);
  String topic=clean(body.get("topic"),200,true),what=clean(body.get("whatStudied"),4000,true);
  FinalYearProjectJournalEntry e=new FinalYearProjectJournalEntry();e.setSession(s);e.setTopic(topic);e.setWhatStudied(what);
  e.setMethodUsed(clean(body.get("methodUsed"),2000,false));e.setOutput(clean(body.get("output"),3000,false));
  e.setDifficulty(clean(body.get("difficulty"),2000,false));e.setNextStep(clean(body.get("nextStep"),1000,false));
  entries.save(e);return entryView(e);
 }
 @Transactional(readOnly=true)
 public Map<String,Object> mine(String username){Student st=eligibleStudent(username);
  List<Map<String,Object>> ss=sessions.findByStudentIdOrderByStartedAtDesc(st.getId()).stream().map(this::sessionView).toList();
  List<Map<String,Object>> jj=entries.findBySessionStudentIdOrderByCreatedAtDesc(st.getId()).stream().map(this::entryView).toList();
  long total=sessions.findByStudentIdOrderByStartedAtDesc(st.getId()).stream().mapToLong(s->currentSeconds(s)).sum();
  return Map.of("sessions",ss,"entries",jj,"activeStudySeconds",total);
 }
 @Transactional(readOnly=true)
 public Map<String,Object> supervisorJournal(String username,Long studentId){
  User actor=users.findByUsername(username).orElseThrow(()->new IllegalArgumentException("User not found."));
  AcademicSession current=clearanceService.currentSession();
  if(current==null)throw new IllegalArgumentException("There is no current academic session.");
  boolean oversight=Set.of("HOD","ADMIN").contains(actor.getRole().toUpperCase(Locale.ROOT));
  boolean assigned=supervision.findForSession(current.getId()).stream()
    .anyMatch(p->p.getStudent().getId().equals(studentId)&&(oversight||p.getSupervisor().getId().equals(actor.getId())));
  if(!assigned)throw new SecurityException("You may view journals only for students assigned to you.");
  List<FinalYearProjectWorkSession> work=sessions.findByStudentIdOrderByStartedAtDesc(studentId);
  List<Map<String,Object>> sessionRows=work.stream().map(this::sessionView).toList();
  List<Map<String,Object>> journalRows=entries.findBySessionStudentIdOrderByCreatedAtDesc(studentId).stream().map(this::entryView).toList();
  long total=work.stream().mapToLong(this::currentSeconds).sum();
  return Map.of("sessions",sessionRows,"entries",journalRows,"activeStudySeconds",total);
 }
 private Student eligibleStudent(String username){User u=users.findByUsername(username).orElseThrow(()->new IllegalArgumentException("User not found."));
  Student st=Optional.ofNullable(u.getStudent()).orElseThrow(()->new IllegalArgumentException("Student account is not linked."));
  FinalYearProjectAccess a=access.findByStudentId(st.getId()).orElseThrow(()->new IllegalArgumentException("Final Year Project registration must be approved before using the journal."));
  if(!"APPROVED".equals(a.getProjectStatus()))throw new SecurityException("Your Final Year Project registration is not yet approved.");
  AcademicSession current=clearanceService.currentSession();
  if(current==null||supervision.findForSession(current.getId()).stream().noneMatch(p->p.getStudent().getId().equals(st.getId())))
   throw new IllegalArgumentException("No current-session Final Year Project supervisor is allocated to your account.");
  return st;
 }
 private FinalYearProjectWorkSession owned(String username,Long id){Student st=eligibleStudent(username);FinalYearProjectWorkSession s=sessions.findById(id).orElseThrow(()->new IllegalArgumentException("Work session not found."));
  if(!s.getStudent().getId().equals(st.getId()))throw new SecurityException("You cannot access another student's work session.");return s;}
 private void requireStatus(FinalYearProjectWorkSession s,String expected){if(!expected.equals(s.getStatus()))throw new IllegalArgumentException("This session is "+s.getStatus().toLowerCase()+".");}
 private long currentSeconds(FinalYearProjectWorkSession s){return s.getActiveSeconds()+("ACTIVE".equals(s.getStatus())&&s.getLastResumedAt()!=null?countableSeconds(s,LocalDateTime.now()):0);}
 private long countableSeconds(FinalYearProjectWorkSession s,LocalDateTime now){
  if(s.getLastResumedAt()==null||s.getLastHeartbeatAt()==null)return 0;
  LocalDateTime cutoff=s.getLastHeartbeatAt().plusSeconds(60);
  LocalDateTime end=now.isBefore(cutoff)?now:cutoff;
  return Math.max(0,Duration.between(s.getLastResumedAt(),end).getSeconds());
 }
 private Map<String,Object> sessionView(FinalYearProjectWorkSession s){return Map.of("id",s.getId(),"category",s.getCategory(),"task",s.getTask(),"status",s.getStatus(),
  "startedAt",s.getStartedAt().toString(),"endedAt",s.getEndedAt()==null?"":s.getEndedAt().toString(),"activeSeconds",currentSeconds(s));}
 private Map<String,Object> entryView(FinalYearProjectJournalEntry e){return Map.of("id",e.getId(),"sessionId",e.getSession().getId(),"topic",e.getTopic(),"whatStudied",e.getWhatStudied(),
  "methodUsed",e.getMethodUsed()==null?"":e.getMethodUsed(),"output",e.getOutput()==null?"":e.getOutput(),"difficulty",e.getDifficulty()==null?"":e.getDifficulty(),
  "nextStep",e.getNextStep()==null?"":e.getNextStep(),"createdAt",e.getCreatedAt().toString());}
 private String clean(String value,int max,boolean required){String v=value==null?"":value.trim();if(required&&v.isBlank())throw new IllegalArgumentException("Complete all required journal fields.");
  if(v.length()>max)throw new IllegalArgumentException("A journal field exceeds its maximum length of "+max+" characters.");return v.isBlank()?null:v;}
}