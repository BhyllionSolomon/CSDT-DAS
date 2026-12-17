package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.CourseCatalogueImport;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface CourseCatalogueImportRepository extends JpaRepository<CourseCatalogueImport, Long> {

    interface HistoryView {
        Long getId();
        String getSourceFilename();
        String getAcademicSession();
        String getSemester();
        String getStatus();
        LocalDateTime getCreatedAt();
        LocalDateTime getConfirmedAt();
    }

    interface PreviewView {
        Long getId();
        String getStatus();
        String getSourceFilename();
        String getAcademicSession();
        String getSemester();
        String getRowsJson();
        String getSectionSummariesJson();
    }

    interface CatalogueView {
        String getAcademicSession();
        String getSemester();
        String getRowsJson();
    }

    @Query("""
            select c.id as id,
                   c.sourceFilename as sourceFilename,
                   c.academicSession as academicSession,
                   c.semester as semester,
                   c.status as status,
                   c.createdAt as createdAt,
                   c.confirmedAt as confirmedAt
            from CourseCatalogueImport c
            order by c.createdAt desc
            """)
    List<HistoryView> findHistorySummaries();

    @Query("""
            select c.id as id,
                   c.status as status,
                   c.sourceFilename as sourceFilename,
                   c.academicSession as academicSession,
                   c.semester as semester,
                   c.rowsJson as rowsJson,
                   c.sectionSummariesJson as sectionSummariesJson
            from CourseCatalogueImport c
            where c.id = :id
            """)
    Optional<PreviewView> findPreviewById(@Param("id") Long id);

    @Query("""
            select c.academicSession as academicSession,
                   c.semester as semester,
                   c.rowsJson as rowsJson
            from CourseCatalogueImport c
            where c.status = :status
            order by c.createdAt desc
            """)
    List<CatalogueView> findCatalogueRowsByStatus(@Param("status") String status);

    @Query("""
            select c.academicSession as academicSession,
                   c.semester as semester,
                   c.rowsJson as rowsJson
            from CourseCatalogueImport c
            where upper(c.academicSession) = upper(:academicSession)
              and upper(c.semester) = upper(:semester)
              and c.status = 'CONFIRMED'
            order by c.createdAt desc
            """)
    List<CatalogueView> findConfirmedCatalogueForSessionSemester(
            @Param("academicSession") String academicSession,
            @Param("semester") String semester
    );

    @Modifying
    @Query("""
            update CourseCatalogueImport c
               set c.rowsJson = :rowsJson,
                   c.sectionSummariesJson = :sectionSummariesJson,
                   c.status = 'CONFIRMED',
                   c.confirmedAt = :confirmedAt
             where c.id = :id
               and c.status <> 'CONFIRMED'
            """)
    int confirmImport(@Param("id") Long id,
                      @Param("rowsJson") String rowsJson,
                      @Param("sectionSummariesJson") String sectionSummariesJson,
                      @Param("confirmedAt") LocalDateTime confirmedAt);
}
