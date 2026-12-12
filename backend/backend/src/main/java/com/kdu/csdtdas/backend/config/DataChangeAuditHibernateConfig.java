package com.kdu.csdtdas.backend.config;

import com.kdu.csdtdas.backend.service.HibernateDataChangeAuditListener;
import org.hibernate.boot.Metadata;
import org.hibernate.boot.spi.BootstrapContext;
import org.hibernate.integrator.spi.Integrator;
import org.hibernate.jpa.boot.spi.IntegratorProvider;
import org.hibernate.engine.spi.SessionFactoryImplementor;
import org.hibernate.event.service.spi.EventListenerRegistry;
import org.hibernate.event.spi.EventType;
import org.hibernate.service.spi.SessionFactoryServiceRegistry;
import org.springframework.boot.hibernate.autoconfigure.HibernatePropertiesCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

@Configuration
public class DataChangeAuditHibernateConfig {
    @Bean
    HibernatePropertiesCustomizer dataChangeAuditIntegrator(HibernateDataChangeAuditListener listener) {
        return properties -> properties.put("hibernate.integrator_provider",
                (IntegratorProvider) () -> List.of(new Integrator() {
                    @Override
                    public void integrate(Metadata metadata, BootstrapContext bootstrapContext,
                                          SessionFactoryImplementor sessionFactory) {
                        EventListenerRegistry registry = bootstrapContext.getServiceRegistry()
                                .getService(EventListenerRegistry.class);
                        registry.appendListeners(EventType.POST_INSERT, listener);
                        registry.appendListeners(EventType.POST_UPDATE, listener);
                        registry.appendListeners(EventType.POST_DELETE, listener);
                    }

                    @Override
                    public void disintegrate(SessionFactoryImplementor sessionFactory,
                                             SessionFactoryServiceRegistry serviceRegistry) {
                    }
                }));
    }
}
