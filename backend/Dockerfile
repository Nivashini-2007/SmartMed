# Multi-stage build for SmartMed Java 21 Spring Boot backend
FROM maven:3.9.9-eclipse-temurin-21-alpine AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -B dependency:go-offline
COPY src ./src
RUN mvn -B package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S smartmed && adduser -S smartmed -G smartmed
COPY --from=build /app/target/smartmed-backend-*.jar app.jar
RUN chown smartmed:smartmed app.jar
USER smartmed
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
  CMD wget -qO- http://localhost:8080/api/health || exit 1
ENTRYPOINT ["java", "-jar", "app.jar"]
