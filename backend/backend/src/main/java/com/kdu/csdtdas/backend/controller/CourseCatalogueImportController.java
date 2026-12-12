package com.kdu.csdtdas.backend.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kdu.csdtdas.backend.entity.CourseCatalogueImport;
import com.kdu.csdtdas.backend.repository.CourseCatalogueImportRepository;
import org.apache.poi.xwpf.usermodel.*;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayInputStream;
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
    private static final Pattern COURSE_CODE = Pattern.compile("(?i)^(?:KDU\\s*[–—-]?\\s*)?[A-Z]{2,4}\\s*-?\\s*\\d{3}$");
    private static final Pattern KDU_CODE = Pattern.compile("(?i)^KDU\\s*[–—-]?\\s*([A-Z]{2,4})\\s*-?\\s*(\\d{3})$");
    private static final Pattern PLAIN_CODE = Pattern.compile("(?i)^([A-Z]{2,4})\\s*-?\\s*(\\d{3})$");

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
        if (!Set.of("FIRST", "SECOND").contains(semester.trim().toUpperCase(Locale.ROOT)))
            return ResponseEntity.badRequest().body(Map.of("message", "Semester must be First or Second."));

        ExtractionResult extracted = extract(file.getBytes());
        if (extracted.rows().isEmpty())
            return ResponseEntity.badRequest().body(Map.of("message", "No course rows were detected. Check the document's course-code and table columns."));
        CourseCatalogueImport record = new CourseCatalogueImport();
        record.setSourceFilename(file.getOriginalFilename());
        record.setAcademicSession(academicSession.trim());
        record.setSemester(semester.trim().toUpperCase(Locale.ROOT));
        record.setSourceDocument(file.getBytes());
        record.setRowsJson(mapper.writeValueAsString(extracted.rows()));
        record.setSectionSummariesJson(mapper.writeValueAsString(extracted.sections()));
        record.setStatus("PREVIEW");
        repository.save(record);
        return ResponseEntity.ok(previewPayload(record, extracted.rows(), extracted.sections()));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('HOD','ADMIN')")
    public List<Map<String,Object>> history() {
        return repository.findHistorySummaries().stream().map(r -> Map.<String,Object>of(
                "id", r.getId(), "sourceFilename", r.getSourceFilename(), "academicSession", r.getAcademicSession(),
                "semester", r.getSemester(), "status", r.getStatus(), "createdAt", r.getCreatedAt(),
                "confirmedAt", r.getConfirmedAt() == null ? "" : r.getConfirmedAt())).toList();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('HOD','ADMIN')")
    public ResponseEntity<?> getPreview(@PathVariable Long id) throws IOException {
        CourseCatalogueImportRepository.PreviewView record = repository.findPreviewById(id).orElse(null);
        if (record == null) return ResponseEntity.notFound().build();
        List<Map<String,Object>> rows = mapper.readValue(record.getRowsJson(), new TypeReference<>() {});
        List<Map<String,Object>> sections = record.getSectionSummariesJson() == null || record.getSectionSummariesJson().isBlank()
                ? List.of() : mapper.readValue(record.getSectionSummariesJson(), new TypeReference<>() {});
        return ResponseEntity.ok(previewPayload(record, rows, sections));
    }

    @PutMapping("/{id}/confirm")
    @PreAuthorize("hasAnyRole('HOD','ADMIN')")
    @Transactional
    public ResponseEntity<?> confirm(@PathVariable Long id, @RequestBody Map<String,Object> body) throws IOException {
        CourseCatalogueImportRepository.PreviewView record = repository.findPreviewById(id).orElse(null);
        if (record == null) return ResponseEntity.notFound().build();
        if ("CONFIRMED".equals(record.getStatus()))
            return ResponseEntity.badRequest().body(Map.of("message", "This import has already been confirmed."));
        Object value = body.get("rows");
        if (!(value instanceof List<?> list) || list.isEmpty())
            return ResponseEntity.badRequest().body(Map.of("message", "At least one course row is required."));

        Set<String> identities = new HashSet<>();
        for (Object item : list) {
            if (!(item instanceof Map<?,?> row))
                return ResponseEntity.badRequest().body(Map.of("message", "Invalid course row."));
            String code = text(row.get("courseCode")).trim().toUpperCase(Locale.ROOT);
            String title = text(row.get("courseTitle")).trim();
            String programme = text(row.get("programme")).trim().toUpperCase(Locale.ROOT);
            String level = text(row.get("level")).trim();
            int units = number(row.get("creditUnits"));
            String status = text(row.get("status")).trim().toUpperCase(Locale.ROOT);
            if (!COURSE_CODE.matcher(code).matches() || title.isBlank()
                    || !Set.of("CS","CYB","IFT","SEN").contains(programme)
                    || !Set.of("100","200","300","400").contains(level)
                    || units < 1 || !Set.of("C","R").contains(status)
                    || text(row.get("lectureHours")).isBlank() || text(row.get("practicalHours")).isBlank()
                    || number(row.get("lectureHours")) < 0 || number(row.get("practicalHours")) < 0)
                return ResponseEntity.badRequest().body(Map.of("message", "Check every row: programme, level, valid course code, title, positive credit units, C/R status and non-negative LH/PH are required."));
            String identity = programme + "|" + level + "|" + normalizeCode(code);
            if (!identities.add(identity))
                return ResponseEntity.badRequest().body(Map.of("message", "Duplicate course code found within the same programme and level: " + code));
        }

        String rowsJson = mapper.writeValueAsString(list);
        Object sections = body.get("sectionSummaries");
        String sectionsJson = sections == null
                ? record.getSectionSummariesJson()
                : mapper.writeValueAsString(sections);
        int updated = repository.confirmImport(id, rowsJson, sectionsJson, LocalDateTime.now());
        if (updated == 0)
            return ResponseEntity.badRequest().body(Map.of("message", "This import has already been confirmed."));
        return ResponseEntity.ok(Map.of("id", record.getId(), "status", "CONFIRMED", "confirmedRows", list.size()));
    }

    @GetMapping("/catalogue")
    @PreAuthorize("hasAnyRole('HOD','ADMIN','LECTURER','ADJUNCT','LEVEL_ADVISER','STUDENT')")
    public List<Map<String,Object>> catalogue(@RequestParam(required = false) String programme,
                                               @RequestParam(required = false) String level,
                                               @RequestParam(required = false) String academicSession,
                                               @RequestParam(required = false) String semester) throws IOException {
        List<Map<String,Object>> result = new ArrayList<>();
        for (CourseCatalogueImportRepository.CatalogueView record : repository.findCatalogueRowsByStatus("CONFIRMED")) {
            if (academicSession != null && !academicSession.equalsIgnoreCase(record.getAcademicSession())) continue;
            if (semester != null && !semester.equalsIgnoreCase(record.getSemester())) continue;
            List<Map<String,Object>> rows = mapper.readValue(record.getRowsJson(), new TypeReference<>() {});
            for (Map<String,Object> row : rows) {
                if (programme != null && !programme.equalsIgnoreCase(String.valueOf(row.get("programme")))) continue;
                if (level != null && !level.equalsIgnoreCase(String.valueOf(row.get("level")))) continue;
                Map<String,Object> item = new LinkedHashMap<>(row);
                item.put("academicSession", record.getAcademicSession());
                item.put("semester", record.getSemester());
                result.add(item);
            }
        }
        return result;
    }

    private Map<String,Object> previewPayload(CourseCatalogueImport record, List<Map<String,Object>> rows,
                                               List<Map<String,Object>> sections) {
        Map<String,Object> payload = new LinkedHashMap<>();
        payload.put("id", record.getId());
        payload.put("status", record.getStatus());
        payload.put("sourceFilename", record.getSourceFilename());
        payload.put("academicSession", record.getAcademicSession());
        payload.put("semester", record.getSemester());
        payload.put("rows", rows);
        payload.put("sectionSummaries", sections);
        payload.put("rowCount", rows.size());
        return payload;
    }

    private Map<String,Object> previewPayload(CourseCatalogueImportRepository.PreviewView record,
                                               List<Map<String,Object>> rows, List<Map<String,Object>> sections) {
        Map<String,Object> payload = new LinkedHashMap<>();
        payload.put("id", record.getId());
        payload.put("status", record.getStatus());
        payload.put("sourceFilename", record.getSourceFilename());
        payload.put("academicSession", record.getAcademicSession());
        payload.put("semester", record.getSemester());
        payload.put("rows", rows);
        payload.put("sectionSummaries", sections);
        payload.put("rowCount", rows.size());
        return payload;
    }

    private ExtractionResult extract(byte[] bytes) throws IOException {
        List<Map<String,Object>> rows = new ArrayList<>();
        List<Map<String,Object>> sections = new ArrayList<>();
        String programme = "";
        String level = "";
        try (XWPFDocument doc = new XWPFDocument(new ByteArrayInputStream(bytes))) {
            for (IBodyElement element : doc.getBodyElements()) {
                if (element instanceof XWPFParagraph p) {
                    String heading = p.getText().replaceAll("\\s+", " ").trim().toUpperCase(Locale.ROOT);
                    if (heading.contains("COMPUTER SCIENCE")) programme = "CS";
                    else if (heading.contains("CYBERSECURITY")) programme = "CYB";
                    else if (heading.contains("INFORMATION TECHNOLOGY")) programme = "IFT";
                    else if (heading.contains("SOFTWARE ENGINEERING")) programme = "SEN";
                    Matcher lm = Pattern.compile("(100|200|300|400)\\s*LEVEL").matcher(heading);
                    if (lm.find()) level = lm.group(1);
                } else if (element instanceof XWPFTable table) {
                    int sectionStart = rows.size();
                    Integer declaredTotal = null;
                    for (XWPFTableRow tr : table.getRows()) {
                        List<String> cells = tr.getTableCells().stream()
                                .map(c -> c.getText().replaceAll("\\s+", " ").trim()).toList();
                        String joined = String.join(" ", cells).trim();
                        if (joined.toUpperCase(Locale.ROOT).matches(".*\\bTOTAL\\b.*")) {
                            for (String cell : cells) {
                                Matcher total = Pattern.compile("(?i)^\\s*TOTAL\\s*(\\d+)\\s*$").matcher(cell);
                                if (total.matches()) declaredTotal = Integer.valueOf(total.group(1));
                                else if (cell.trim().matches("\\d+") && declaredTotal == null)
                                    declaredTotal = Integer.valueOf(cell.trim());
                            }
                            continue;
                        }
                        if (cells.isEmpty()) continue;
                        String rawCode = cells.get(0).trim();
                        if (!COURSE_CODE.matcher(rawCode).matches()) continue;
                        String code = normalizeCode(rawCode);
                        String title = cell(cells, 1);
                        Integer units = integer(cells, 2);
                        String status = cell(cells, 3).toUpperCase(Locale.ROOT);
                        Integer lh = integer(cells, 4), ph = integer(cells, 5);
                        Map<String,Object> row = new LinkedHashMap<>();
                        row.put("programme", programme);
                        row.put("level", level);
                        row.put("courseCode", code);
                        row.put("sourceCourseCode", rawCode);
                        row.put("courseTitle", title);
                        row.put("creditUnits", units);
                        row.put("status", status);
                        row.put("lectureHours", lh);
                        row.put("practicalHours", ph);
                        List<String> issues = new ArrayList<>();
                        if (programme.isBlank()) issues.add("Programme heading was not detected.");
                        if (level.isBlank()) issues.add("Level heading was not detected.");
                        if (title.isBlank()) issues.add("Course title is missing.");
                        if (units == null || units < 1) issues.add("Credit units need review.");
                        if (!Set.of("C","R").contains(status)) issues.add("Course status needs review.");
                        if (lh == null || ph == null || lh < 0 || ph < 0) issues.add("Lecture/practical hours need review.");
                        if (!rawCode.equalsIgnoreCase(code) && rawCode.replaceAll("\\s+", "").replace('–','-').replace('—','-').equalsIgnoreCase(code) == false)
                            issues.add("Course-code separator was normalised; verify the code against the source.");
                        row.put("issues", issues);
                        rows.add(row);
                    }
                    int calculated = rows.subList(sectionStart, rows.size()).stream()
                            .mapToInt(r -> number(r.get("creditUnits"))).sum();
                    Map<String,Object> summary = new LinkedHashMap<>();
                    summary.put("programme", programme);
                    summary.put("level", level);
                    summary.put("courseCount", rows.size() - sectionStart);
                    summary.put("calculatedUnits", calculated);
                    summary.put("declaredUnits", declaredTotal);
                    summary.put("unitsMatch", declaredTotal == null || declaredTotal == calculated);
                    if (declaredTotal != null && declaredTotal != calculated)
                        summary.put("issue", "Declared total is " + declaredTotal + " units; extracted rows add up to " + calculated + ".");
                    else if (declaredTotal == null)
                        summary.put("issue", "No declared total was found in this table; verify the source.");
                    else summary.put("issue", "");
                    sections.add(summary);
                }
            }
        }
        Set<String> seen = new HashSet<>();
        for (Map<String,Object> row : rows) {
            String identity = row.get("programme") + "|" + row.get("level") + "|" + row.get("courseCode");
            if (!seen.add(identity)) {
                @SuppressWarnings("unchecked")
                List<String> issues = (List<String>) row.get("issues");
                issues.add("Duplicate course code in this programme and level; verify before confirming.");
            }
        }
        return new ExtractionResult(rows, sections);
    }

    private List<Map<String,Object>> readSections(CourseCatalogueImport record) throws IOException {
        if (record.getSectionSummariesJson() == null || record.getSectionSummariesJson().isBlank()) return List.of();
        return mapper.readValue(record.getSectionSummariesJson(), new TypeReference<>() {});
    }

    private static String normalizeCode(String value) {
        String code = value.trim().replace('–','-').replace('—','-').replaceAll("\\s+", " ");
        Matcher kdu = KDU_CODE.matcher(code);
        if (kdu.matches()) return "KDU-" + kdu.group(1).toUpperCase(Locale.ROOT) + kdu.group(2);
        Matcher plain = PLAIN_CODE.matcher(code);
        if (plain.matches()) return plain.group(1).toUpperCase(Locale.ROOT) + plain.group(2);
        return code.toUpperCase(Locale.ROOT).replaceAll("\\s+", "");
    }
    private static String cell(List<String> cells, int i) { return i < cells.size() ? cells.get(i).trim() : ""; }
    private static Integer integer(List<String> cells, int i) {
        try {
            String value = cell(cells, i).replaceAll("[^0-9-]", "");
            return value.isBlank() ? null : Integer.valueOf(value);
        } catch (Exception e) { return null; }
    }
    private static String text(Object value) { return value == null ? "" : String.valueOf(value); }
    private static int number(Object value) {
        try { return Integer.parseInt(String.valueOf(value)); } catch (Exception e) { return 0; }
    }
    private record ExtractionResult(List<Map<String,Object>> rows, List<Map<String,Object>> sections) {}
}
