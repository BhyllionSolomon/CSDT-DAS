package com.kdu.csdtdas.backend.service;

import com.kdu.csdtdas.backend.entity.*;
import com.kdu.csdtdas.backend.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.InputStream;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.*;

@Service
@Transactional
public class FinalYearProjectAccessService {
    public record EvidenceDownload(byte[] bytes,String contentType,String fileName) {}
    private static final long MAX_FILE = 10L * 1024 * 1024;
    private static final long MAX_REQUEST = 30L * 1024 * 1024;
    private static final Set<String> TYPES = Set.of("application/pdf", "image/jpeg", "image/png");
    private final FinalYearProjectAccessRepository accessRepo;
    private final FinalYearProjectEvidenceRepository evidenceRepo;
    private final StudentActivationCodeRepository activationCodeRepo;
    private final AdviserAssignmentRepository adviserAssignmentRepo;
    private final UserRepository userRepo;
    private final StudentRepository studentRepo;
    private final ProjectSupervisionRepository supervisionRepo;
    private final RegistrationClearanceService clearanceService;

    public FinalYearProjectAccessService(FinalYearProjectAccessRepository accessRepo,
            FinalYearProjectEvidenceRepository evidenceRepo, StudentActivationCodeRepository activationCodeRepo,
            AdviserAssignmentRepository adviserAssignmentRepo, UserRepository userRepo, StudentRepository studentRepo, ProjectSupervisionRepository supervisionRepo,
            RegistrationClearanceService clearanceService) {
        this.accessRepo=accessRepo; this.evidenceRepo=evidenceRepo; this.activationCodeRepo=activationCodeRepo;
        this.adviserAssignmentRepo=adviserAssignmentRepo; this.userRepo=userRepo;
        this.studentRepo=studentRepo; this.supervisionRepo=supervisionRepo; this.clearanceService=clearanceService;
    }

    @Transactional(readOnly=true)
    public Map<String,Object> mine(String username) {
        User user=requiredUser(username);
        if(user.getStudent()==null) throw new IllegalArgumentException("This account is not linked to a student record.");
        FinalYearProjectAccess a=accessRepo.findByStudentId(user.getStudent().getId()).orElse(null);
        Map<String,Object> result = new LinkedHashMap<>(view(a));
        result.put("accessMode", accessMode(username));
        Student student = user.getStudent();
        StudentActivationCode activation = activationCodeRepo.findByStudentId(student.getId()).orElse(null);
        boolean fypActivated = activation != null
                && (activation.getUsedAt() != null || activation.getFypModuleUsedAt() != null);
        result.put("fypModuleActivated", fypActivated);
        result.put("fypModuleCodeIssued", activation != null && activation.getFypModuleCodeHash() != null);
        result.put("fullApplicationActivated", clearanceService.isFullActivationApproved(student.getId()));
        return result;
    }

    public Map<String,Object> submit(String username, List<MultipartFile> files) {
        User user=requiredUser(username);
        Student student=Optional.ofNullable(user.getStudent()).orElseThrow(()->new IllegalArgumentException("Your account is not linked to a student record."));
        if(!hasCurrentAllocation(student.getId())) throw new IllegalArgumentException("A current-session Final Year Project supervisor allocation must exist before submitting this request.");
        if(files==null || files.isEmpty() || files.size()>5 || files.stream().allMatch(MultipartFile::isEmpty))
            throw new IllegalArgumentException("Upload between 1 and 5 payment or registration evidence files.");
        long totalBytes=files.stream().filter(Objects::nonNull).mapToLong(MultipartFile::getSize).sum();
        if(totalBytes>MAX_REQUEST) throw new IllegalArgumentException("The combined evidence upload must not exceed 30 MB.");
        FinalYearProjectAccess a=accessRepo.findByStudentId(student.getId()).orElseGet(()->{FinalYearProjectAccess x=new FinalYearProjectAccess();x.setStudent(student);return x;});
        if("APPROVED".equals(a.getProjectStatus())) throw new IllegalArgumentException("Your Final Year Project registration is already approved.");
        a.setProjectStatus("UNDER_REVIEW"); a.setRejectionReason(null); a.setSubmittedAt(LocalDateTime.now());
        accessRepo.save(a);
        for(MultipartFile file:files) {
            if(file==null || file.isEmpty()) continue;
            if(file.getSize()>MAX_FILE) throw new IllegalArgumentException("Each evidence file must be 10 MB or smaller.");
            String type=Optional.ofNullable(file.getContentType()).orElse("").toLowerCase(Locale.ROOT);
            if(!TYPES.contains(type)) throw new IllegalArgumentException("Only PDF, JPG and PNG evidence files are accepted.");
            try {
                byte[] signature;
                try(InputStream check=file.getInputStream()){signature=check.readNBytes(8);}
                boolean valid = (type.equals("application/pdf") && signature.length >= 5
                        && signature[0]=='%' && signature[1]=='P' && signature[2]=='D' && signature[3]=='F' && signature[4]=='-')
                    || (type.equals("image/png") && signature.length == 8
                        && java.util.Arrays.equals(signature, new byte[]{(byte)137,80,78,71,13,10,26,10}))
                    || (type.equals("image/jpeg") && signature.length >= 3
                        && (signature[0]&255)==255 && (signature[1]&255)==216 && (signature[2]&255)==255);
                if(!valid) throw new IllegalArgumentException("The uploaded file content does not match its declared PDF, JPG or PNG type.");
                byte[] fileData=file.getBytes();
                FinalYearProjectEvidence e=new FinalYearProjectEvidence();
                e.setAccess(a); e.setOriginalName(cleanName(file.getOriginalFilename())); e.setFileData(fileData);
                e.setContentType(type); e.setSizeBytes(fileData.length); e.setUploadedBy(username);
                evidenceRepo.save(e);
            } catch(Exception ex) { throw new IllegalStateException("Could not securely store evidence. Please retry.",ex); }
        }
        return view(a);
    }

    @Transactional(readOnly=true)
    public List<Map<String,Object>> eligibleStudents(String username) {
        User reviewer=requiredUser(username);
        String role=accessRole(reviewer);
        if(!Set.of("HOD","ADMIN","LEVEL_ADVISER").contains(role)) throw new SecurityException("Only an authorised Level Adviser or HOD can enrol students.");
        Map<Long,Student> assigned=new LinkedHashMap<>();
        AcademicSession current=clearanceService.currentSession();
        if(current==null) return List.of();
        for(ProjectSupervision p:supervisionRepo.findForSession(current.getId())) {
            Student s=p.getStudent();
            if(s!=null && withinScope(reviewer,s,role)) assigned.putIfAbsent(s.getId(),s);
        }
        return assigned.values().stream().filter(s->accessRepo.findByStudentId(s.getId()).isEmpty())
            .map(s->Map.<String,Object>of("studentId",s.getId(),"matricNumber",s.getMatricNumber(),"studentName",s.getFullName(),
                "programme",s.getProgramme().getName(),"level",s.getLevel().getName()))
            .toList();
    }

    public Map<String,Object> enrol(Long studentId,String username) {
        User reviewer=requiredUser(username);
        Student student=studentRepo.findById(studentId).orElseThrow(()->new IllegalArgumentException("Student not found."));
        assertScope(reviewer,student);
        if(!hasCurrentAllocation(studentId)) throw new IllegalArgumentException("A current-session Final Year Project supervisor must be allocated before enrolment.");
        FinalYearProjectAccess a=accessRepo.findByStudentId(studentId).orElse(null);
        if(a==null) {
            a=new FinalYearProjectAccess(); a.setStudent(student); a.setProjectStatus("NOT_SUBMITTED");
            a.setPaymentStatus("PENDING"); a=accessRepo.save(a);
        }
        return view(a);
    }

    @Transactional(readOnly=true)
    public List<Map<String,Object>> reviewQueue(String username) {
        User reviewer=requiredUser(username);
        String role=accessRole(reviewer);
        if(!Set.of("HOD","ADMIN","LEVEL_ADVISER").contains(role)) throw new SecurityException("Only an authorised Level Adviser or HOD can review applications.");
        return accessRepo.findAllByOrderBySubmittedAtDesc().stream().filter(a->withinScope(reviewer,a.getStudent(),role))
                .map(this::view).toList();
    }

    public Map<String,Object> approveProject(Long studentId,String username) {
        User reviewer=requiredUser(username); Student student=studentRepo.findById(studentId).orElseThrow(()->new IllegalArgumentException("Student not found."));
        assertScope(reviewer,student);
        FinalYearProjectAccess a=accessRepo.findByStudentId(studentId).orElseThrow(()->new IllegalArgumentException("No application exists for this student."));
        if(!"UNDER_REVIEW".equals(a.getProjectStatus())) throw new IllegalArgumentException("Only an application under review can be approved.");
        if(evidenceRepo.findByAccessIdOrderByUploadedAtDesc(a.getId()).isEmpty()) throw new IllegalArgumentException("Evidence must be uploaded before approval.");
        a.setProjectStatus("APPROVED"); a.setProjectApprovedAt(LocalDateTime.now()); a.setProjectApprovedBy(username); a.setRejectionReason(null);
        return view(accessRepo.save(a));
    }

    public Map<String,Object> rejectProject(Long studentId,String reason,String username) {
        User reviewer=requiredUser(username); Student student=studentRepo.findById(studentId).orElseThrow(()->new IllegalArgumentException("Student not found."));
        assertScope(reviewer,student);
        if(reason==null || reason.isBlank() || reason.length()>500) throw new IllegalArgumentException("Provide a rejection reason (maximum 500 characters).");
        FinalYearProjectAccess a=accessRepo.findByStudentId(studentId).orElseThrow(()->new IllegalArgumentException("No application exists for this student."));
        a.setProjectStatus("REJECTED"); a.setRejectionReason(reason.trim()); a.setProjectApprovedBy(username); a.setProjectApprovedAt(LocalDateTime.now());
        return view(accessRepo.save(a));
    }

    public Map<String,Object> clearPayment(Long studentId,String username) {
        User reviewer=requiredUser(username); Student student=studentRepo.findById(studentId).orElseThrow(()->new IllegalArgumentException("Student not found."));
        assertScope(reviewer,student);
        FinalYearProjectAccess a=accessRepo.findByStudentId(studentId).orElseThrow(()->new IllegalArgumentException("No application exists for this student."));
        if(!"APPROVED".equals(a.getProjectStatus())) throw new IllegalArgumentException("Approve Final Year Project registration before clearing payment.");
        a.setPaymentStatus("CLEARED"); a.setPaymentClearedAt(LocalDateTime.now()); a.setPaymentClearedBy(username);
        return view(accessRepo.save(a));
    }

    @Transactional(readOnly=true)
    public boolean fypModuleActivated(String username) {
        User user = userRepo.findByUsername(username).orElse(null);
        if (user == null || user.getStudent() == null) return false;
        return activationCodeRepo.findByStudentId(user.getStudent().getId())
                .map(code -> code.getUsedAt() != null || code.getFypModuleUsedAt() != null)
                .orElse(false);
    }

    @Transactional(readOnly=true)
    public boolean paymentCleared(String username) {
        User u=userRepo.findByUsername(username).orElse(null);
        if(u==null||u.getStudent()==null)return false;
        return accessRepo.findByStudentId(u.getStudent().getId())
                .map(a->"APPROVED".equals(a.getProjectStatus()) && "CLEARED".equals(a.getPaymentStatus()))
                .orElse(false);
    }

    @Transactional(readOnly=true)
    public String accessMode(String username) {
        User u=userRepo.findByUsername(username).orElse(null);
        if(u==null || u.getStudent()==null) return "FULL";

        Student student = u.getStudent();
        boolean is400Level = student.getLevel() != null && Integer.valueOf(400).equals(student.getLevel().getLevelNumber());
        boolean activatedForFyp = activationCodeRepo.findByStudentId(student.getId())
                .map(code -> code.getUsedAt() != null || code.getFypModuleUsedAt() != null).orElse(false);
        if (is400Level) {
            boolean fullActivated = clearanceService.isFullActivationApproved(student.getId());
            if (fullActivated) return activatedForFyp ? "FULL" : "FULL_NO_FYP";
            return activatedForFyp ? "PROJECT_ONLY" : "REGISTRATION_ONLY";
        }

        // Preserve the existing access model for every cohort outside the 400 Level rollout.
        if (hasCurrentAllocation(student.getId())) return "PROJECT_ONLY";
        if (activatedForFyp) return "PROJECT_ONLY";

        FinalYearProjectAccess a=accessRepo.findByStudentId(u.getStudent().getId()).orElse(null);
        if(a==null) return "FULL";
        // FYP workspace access is not held back by the separate payment-review workflow.
        if(!"APPROVED".equals(a.getProjectStatus())) return "PROJECT_ONLY";
        return "CLEARED".equals(a.getPaymentStatus()) ? "FULL" : "PROJECT_ONLY";
    }

    @Transactional(readOnly=true)
    public List<Map<String,Object>> evidence(Long studentId,String username) {
        User reviewer=requiredUser(username); Student student=studentRepo.findById(studentId).orElseThrow(()->new IllegalArgumentException("Student not found."));
        assertScope(reviewer,student);
        FinalYearProjectAccess a=accessRepo.findByStudentId(studentId).orElseThrow(()->new IllegalArgumentException("No application exists."));
        return evidenceRepo.findByAccessIdOrderByUploadedAtDesc(a.getId()).stream().map(e->Map.<String,Object>of(
            "id",e.getId(),"fileName",e.getOriginalName(),"contentType",e.getContentType(),"sizeBytes",e.getSizeBytes(),"uploadedAt",e.getUploadedAt()
        )).toList();
    }

    @Transactional(readOnly=true)
    public EvidenceDownload downloadEvidence(Long studentId,Long evidenceId,String username) {
        User reviewer=requiredUser(username);
        Student student=studentRepo.findById(studentId).orElseThrow(()->new IllegalArgumentException("Student not found."));
        assertScope(reviewer,student);
        FinalYearProjectAccess a=accessRepo.findByStudentId(studentId).orElseThrow(()->new IllegalArgumentException("No application exists."));
        FinalYearProjectEvidence e=evidenceRepo.findById(evidenceId).orElseThrow(()->new IllegalArgumentException("Evidence file not found."));
        if(!e.getAccess().getId().equals(a.getId()))throw new SecurityException("This evidence does not belong to the selected student.");
        byte[] fileData=e.getFileData();
        if(fileData==null||fileData.length==0)throw new IllegalArgumentException("The evidence file is unavailable.");
        return new EvidenceDownload(fileData,e.getContentType(),e.getOriginalName());
    }

    private boolean hasCurrentAllocation(Long studentId) {
        AcademicSession current=clearanceService.currentSession();
        return current!=null && supervisionRepo.findForSession(current.getId()).stream()
                .anyMatch(p->p.getStudent().getId().equals(studentId));
    }

    private boolean withinScope(User r,Student s,String role) {
        if("HOD".equals(role)||"ADMIN".equals(role)) return true;
        if (s.getProgramme() == null || s.getLevel() == null) return false;
        List<AdviserAssignment> activeAssignments = adviserAssignmentRepo.findActiveByUser(r.getId());
        boolean assigned = activeAssignments.stream()
                .anyMatch(a -> a.getProgramme().getId().equals(s.getProgramme().getId())
                        && a.getLevel() != null && a.getLevel().getId().equals(s.getLevel().getId()));
        if (assigned) return true;
        return activeAssignments.isEmpty() && r.getProgramme()!=null && r.getLevel()!=null
                && r.getProgramme().getId().equals(s.getProgramme().getId())
                && r.getLevel().getId().equals(s.getLevel().getId());
    }
    private void assertScope(User r,Student s) {
        String role=accessRole(r);
        if(!Set.of("HOD","ADMIN","LEVEL_ADVISER").contains(role) || !withinScope(r,s,role))
            throw new SecurityException("You may review only students within your assigned programme and level.");
    }
    private String accessRole(User user) {
        Set<String> roles = user.getRoles();
        if (roles.contains("ADMIN")) return "ADMIN";
        if (roles.contains("HOD")) return "HOD";
        if (roles.contains("LEVEL_ADVISER")) return "LEVEL_ADVISER";
        return user.getRole() == null ? "" : user.getRole().toUpperCase(Locale.ROOT);
    }

    private User requiredUser(String username){return userRepo.findByUsername(username).orElseThrow(()->new IllegalArgumentException("User not found."));}
    private String cleanName(String name){
        String n=Paths.get(Optional.ofNullable(name).orElse("evidence")).getFileName().toString();
        if(n.isBlank())n="evidence";
        return n.length()>255?n.substring(n.length()-255):n;
    }
    private Map<String,Object> view(FinalYearProjectAccess a) {
        if(a==null)return Map.of("enrolled",false,"projectStatus","NOT_SUBMITTED","paymentStatus","PENDING","evidence",List.of());
        Map<String,Object> result=new LinkedHashMap<>();
        result.put("enrolled",true);
        result.put("studentId",a.getStudent().getId());
        result.put("matricNumber",a.getStudent().getMatricNumber());
        result.put("studentName",a.getStudent().getFullName());
        result.put("programme",a.getStudent().getProgramme().getName());
        result.put("level",a.getStudent().getLevel().getName());
        result.put("projectStatus",a.getProjectStatus());
        result.put("paymentStatus",a.getPaymentStatus());
        result.put("rejectionReason",Optional.ofNullable(a.getRejectionReason()).orElse(""));
        result.put("submittedAt",Optional.ofNullable(a.getSubmittedAt()).map(Object::toString).orElse(""));
        result.put("projectApprovedAt",Optional.ofNullable(a.getProjectApprovedAt()).map(Object::toString).orElse(""));
        result.put("projectApprovedBy",Optional.ofNullable(a.getProjectApprovedBy()).orElse(""));
        result.put("paymentClearedAt",Optional.ofNullable(a.getPaymentClearedAt()).map(Object::toString).orElse(""));
        result.put("paymentClearedBy",Optional.ofNullable(a.getPaymentClearedBy()).orElse(""));
        result.put("evidence",evidenceRepo.findByAccessIdOrderByUploadedAtDesc(a.getId()).stream().map(e->Map.of(
            "id",e.getId(),"fileName",e.getOriginalName(),"contentType",e.getContentType(),"sizeBytes",e.getSizeBytes(),"uploadedAt",e.getUploadedAt().toString())).toList());
        return result;
    }
}