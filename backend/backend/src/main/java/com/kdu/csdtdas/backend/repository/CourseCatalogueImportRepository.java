package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.CourseCatalogueImport;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface CourseCatalogueImportRepository extends JpaRepository<CourseCatalogueImport, Long> {
    List<CourseCatalogueImport> findAllByOrderByCreatedAtDesc();
    List<CourseCatalogueImport> findByStatusOrderByCreatedAtDesc(String status);
}
