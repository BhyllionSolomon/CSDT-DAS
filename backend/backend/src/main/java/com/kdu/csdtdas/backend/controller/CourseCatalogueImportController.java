package com.kdu.csdtdas.backend.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kdu.csdtdas.backend.entity.CourseCatalogueImport;
import com.kdu.csdtdas.backend.repository.CourseCatalogueImportRepository;
import org.apache.poi.xwpf.usermodel.*;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/course-catalogue-imports")
public class CourseCatalogueImportController {
    private final CourseCatalogueImportRepository repository;
    private final ObjectMapper mapper;
    private static final Pattern COURSE_CODE = Pattern.compile("(?i)^(KDU[-– ]*)?[A-Z]{2,4}[- ]?\\d{3}$");

    public CourseCatalogueImportController(CourseCatalogueImportRepository repository, ObjectMapper mapper) {
        this.repository = repository;
        this.mapper = mapper;
    }

    @PostMapping(value = "/preview", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('HOD','ADMIN')")
    public ResponseEntity<?> preview(@RequestPart("file") MultipartFile file,
                                     @RequestParam("academicSession") String academicSession,
                                     @RequestParam(defaultValue = "FIRST") String semester) throws IOException {
        if (file.isEmpty() || file.getOriginalFilename() == null || !file.getOriginalFilename().toLowerCase(Locale.ROOT).endsWith(".docx"))
            return ResponseEntity.badRequest().body(Map.of("message", "Upload a valid Word .docx document."));
        if (academicSession == null || academicSession.isBlank())
            return ResponseEntity.badRequest().body(Map.of("message", "Academic session is required."));

        List<Map<String,Object>> rows = extract(file.getBytes());
        if (rows.isEmpty()) return ResponseEntity.badRequest().body(Map.of("message", "No course rows were detected. Check the document's table layout."));
        CourseCatalogueImport record = new CourseCatalogueImport();
        record.setSourceFilename(Optional.ofNullable(file.getOriginalFilename()).orElse("course-catalogue.docx"));
        record.setAcademicSession(academicSession.trim());
        record.setSemester(semester.trim().toUpperCase(Locale.ROOT));
        record.setSourceDocument(file.getBytes());
        record.setRowsJson(mapper.writeValueAsString(rows));
        record.setStatus("PREVIEW");
        repository.save(record);
        return ResponseEntity.ok(Map.of("id", record.getId(), "status", record.getStatus(),
                "sourceFilename", record.getSourceFilename(), "academicSession", record.getAcademicSession(),
                "semester", record.getSemester(), "rows", rows, "rowCount", rows.size()));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('HOD','ADMIN')")
    public List<Map<String,Object>> history() {
        return repository.findAllByOrderByCreatedAtDesc().stream().map(r -> Map.<String,Object>of(
                "id", r.getId(), "sourceFilename", r.getSourceFilename(), "academicSession", r.getAcademicSession(),
                "semester", r.getSemester(), "status", r.getStatus(), "createdAt", r.getCreatedAt(),
                "confirmedAt", r.getConfirmedAt() == null ? "" : r.getConfirmedAt())).toList();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('HOD','ADMIN')")
    public ResponseEntity<?> getPreview(@PathVariable Long id) throws IOException {
        return repository.findById(id).<ResponseEntity<?>>map(r -> {
            try { return ResponseEntity.ok(Map.of("id", r.getId(), "status", r.getStatus(),
                    "sourceFilename", r.getSourceFilename(), "academicSession", r.getAcademicSession(),
                    "semester", r.getSemester(), "rows", mapper.readValue(r.getRowsJson(), new TypeReference<List<Map<String,Object>>>(){}))); }
            catch (IOException e) { return ResponseEntity.internalServerError().body(Map.of("message", "Could not read stored preview.")); }
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PutMapping("/{id}/confirm")
    @PreAuthorize("hasAnyRole('HOD','ADMIN')")
    public ResponseEntity<?> confirm(@PathVariable Long id, @RequestBody Map<String,Object> body) throws IOException {
        CourseCatalogueImport record = repository.findById(id).orElse(null);
        if (record == null) return ResponseEntity.notFound().build();
        if ("CONFIRMED".equals(record.getStatus())) return ResponseEntity.badRequest().body(Map.of("message", "This import has already been confirmed."));
        Object rows = body.get("rows");
        if (!(rows instanceof List<?> list) || list.isEmpty()) return ResponseEntity.badRequest().body(Map.of("message", "At least one course row is required."));
        for (Object item : list) {
            if (!(item instanceof Map<?,?> row) || blank(row.get("courseCode")) || blank(row.get("courseTitle"))
                    || number(row.get("creditUnits")) < 1 || blank(row.get("programme")) || blank(row.get("level")))
                return ResponseEntity.badRequest().body(Map.of("message", "Every row needs a course code, title, credit units, programme and level."));
        }
        record.setRowsJson(mapper.writeValueAsString(rows));
        record.setStatus("CONFIRMED");
        record.setConfirmedAt(LocalDateTime.now());
        repository.save(record);
        return ResponseEntity.ok(Map.of("id", record.getId(), "status", record.getStatus(), "confirmedRows", list.size()));
    }

    @GetMapping("/catalogue")
    @PreAuthorize("hasAnyRole('HOD','ADMIN','LECTURER','ADJUNCT','LEVEL_ADVISER','STUDENT')")
    public List<Map<String,Object>> catalogue(@RequestParam(required = false) String programme,
                                               @RequestParam(required = false) String level,
                                               @RequestParam(required = false) String academicSession) throws IOException {
        List<Map<String,Object>> result = new ArrayList<>();
        for (CourseCatalogueImport record : repository.findByStatusOrderByCreatedAtDesc("CONFIRMED")) {
            if (academicSession != null && !academicSession.equalsIgnoreCase(record.getAcademicSession())) continue;
            List<Map<String,Object>> rows = mapper.readValue(record.getRowsJson(), new TypeReference<>() {});
            for (Map<String,Object> row : rows) {
                if (programme != null && !programme.equalsIgnoreCase(String.valueOf(row.get("programme")))) continue;
                if (level != null && !level.equalsIgnoreCase(String.valueOf(row.get("level")))) continue;
                result.add(row);
            }
        }
        return result;
    }

    private List<Map<String,Object>> extract(byte[] bytes) throws IOException {
        List<Map<String,Object>> rows = new ArrayList<>();
        String programme = "";
        String level = "";
        try (XWPFDocument doc = new XWPFDocument(new java.io.ByteArrayInputStream(bytes))) {
            for (IBodyElement element : doc.getBodyElements()) {
                if (element instanceof XWPFParagraph p) {
                    String text = p.getText().replaceAll("\\s+", " ").trim();
                    String upper = text.toUpperCase(Locale.ROOT);
                    if (upper.contains("COMPUTER SCIENCE")) programme = "CS";
                    else if (upper.contains("CYBERSECURITY")) programme = "CYB";
                    else if (upper.contains("INFORMATION TECHNOLOGY")) programme = "IFT";
                    else if (upper.contains("SOFTWARE ENGINEERING")) programme = "SEN";
                    Matcher lm = Pattern.compile("(?i)(100|200|300|400)\\s*LEVEL").matcher(upper);
                    if (lm.find()) level = lm.group(1);
                } else if (element instanceof XWPFTable table) {
                    for (XWPFTableRow tr : table.getRows()) {
                        List<String> cells = tr.getTableCells().stream().map(c -> c.getText().replaceAll("\\s+", " ").trim()).toList();
                        if (cells.size() < 4) continue;
                        String code = cells.get(0).trim().replaceAll("\\s+", " ");
                        if (!COURSE_CODE.matcher(code).matches()) continue;
                        String title = cells.get(1).trim();
                        Integer units = integer(cells, 2);
                        String status = cell(cells, 3).toUpperCase(Locale.ROOT);
                        Integer lh = integer(cells, 4), ph = integer(cells, 5);
                        Map<String,Object> row = new LinkedHashMap<>();
                        row.put("programme", programme); row.put("level", level);
                        row.put("courseCode", code.toUpperCase(Locale.ROOT).replaceAll("\\s+", ""));
                        row.put("courseTitle", title); row.put("creditUnits", units);
                        row.put("status", status); row.put("lectureHours", lh); row.put("practicalHours", ph);
                        List<String> issues = new ArrayList<>();
                        if (programme.isBlank()) issues.add("Programme heading was not detected.");
                        if (level.isBlank()) issues.add("Level heading was not detected.");
                        if (units == null || units < 1) issues.add("Credit units need review.");
                        if (!Set.of("C","R","E").contains(status)) issues.add("Course status needs review.");
                        if (lh == null || ph == null) issues.add("Lecture/practical hours need review.");
                        row.put("issues", issues);
                        rows.add(row);
                    }
                }
            }
        }
        Set<String> seen = new HashSet<>();
        for (Map<String,Object> row : rows) {
            String identity = String.valueOf(row.get("programme")) + "|" + row.get("level") + "|" + String.valueOf(row.get("courseCode")).toUpperCase(Locale.ROOT);
            if (!seen.add(identity)) {
                @SuppressWarnings("unchecked")
                List<String> issues = (List<String>) row.get("issues");
                issues.add("Duplicate course code in this programme and level; verify before confirming.");
            }
        }
        return rows;
    }
    private static String cell(List<String> cells, int i) { return i < cells.size() ? cells.get(i).trim() : ""; }
    private static Integer integer(List<String> cells, int i) { try { return Integer.valueOf(cell(cells,i).replaceAll("[^0-9-]", "")); } catch (Exception e) { return null; } }
    private static boolean blank(Object v) { return v == null || String.valueOf(v).isBlank(); }
    private static int number(Object v) { try { return Integer.parseInt(String.valueOf(v)); } catch (Exception e) { return 0; } }
}
