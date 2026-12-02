package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name="final_year_project_work_sessions", indexes=@Index(columnList="student_id,status"))
public class FinalYearProjectWorkSession {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="student_id",nullable=false) private Student student;
 @Column(nullable=false,length=40) private String category;
 @Column(nullable=false,length=300) private String task;
 @Column(nullable=false,length=20) private String status="ACTIVE";
 @Column(nullable=false) private LocalDateTime startedAt;
 private LocalDateTime lastResumedAt;
 private LocalDateTime lastHeartbeatAt;
 private LocalDateTime endedAt;
 @Column(nullable=false) private long activeSeconds=0;
 @Column(nullable=false) private LocalDateTime updatedAt;
 public FinalYearProjectWorkSession(){}
 @PrePersist @PreUpdate public void touch(){updatedAt=LocalDateTime.now();}
 public Long getId(){return id;} public Student getStudent(){return student;} public void setStudent(Student v){student=v;}
 public String getCategory(){return category;} public void setCategory(String v){category=v;}
 public String getTask(){return task;} public void setTask(String v){task=v;}
 public String getStatus(){return status;} public void setStatus(String v){status=v;}
 public LocalDateTime getStartedAt(){return startedAt;} public void setStartedAt(LocalDateTime v){startedAt=v;}
 public LocalDateTime getLastResumedAt(){return lastResumedAt;} public void setLastResumedAt(LocalDateTime v){lastResumedAt=v;}
 public LocalDateTime getLastHeartbeatAt(){return lastHeartbeatAt;} public void setLastHeartbeatAt(LocalDateTime v){lastHeartbeatAt=v;}
 public LocalDateTime getEndedAt(){return endedAt;} public void setEndedAt(LocalDateTime v){endedAt=v;}
 public long getActiveSeconds(){return activeSeconds;} public void setActiveSeconds(long v){activeSeconds=v;}
}