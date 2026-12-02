package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name="final_year_project_journal_entries")
public class FinalYearProjectJournalEntry {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="session_id",nullable=false) private FinalYearProjectWorkSession session;
 @Column(nullable=false,length=200) private String topic;
 @Column(nullable=false,length=4000) private String whatStudied;
 @Column(length=2000) private String methodUsed;
 @Column(length=3000) private String output;
 @Column(length=2000) private String difficulty;
 @Column(length=1000) private String nextStep;
 @Column(nullable=false) private LocalDateTime createdAt;
 public FinalYearProjectJournalEntry(){}
 @PrePersist public void stamp(){createdAt=LocalDateTime.now();}
 public Long getId(){return id;} public FinalYearProjectWorkSession getSession(){return session;} public void setSession(FinalYearProjectWorkSession v){session=v;}
 public String getTopic(){return topic;} public void setTopic(String v){topic=v;}
 public String getWhatStudied(){return whatStudied;} public void setWhatStudied(String v){whatStudied=v;}
 public String getMethodUsed(){return methodUsed;} public void setMethodUsed(String v){methodUsed=v;}
 public String getOutput(){return output;} public void setOutput(String v){output=v;}
 public String getDifficulty(){return difficulty;} public void setDifficulty(String v){difficulty=v;}
 public String getNextStep(){return nextStep;} public void setNextStep(String v){nextStep=v;}
 public LocalDateTime getCreatedAt(){return createdAt;}
}