package com.smartmed.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConfigurationProperties(prefix = "smartmed")
public class SchedulingProperties {
    private Scheduling scheduling = new Scheduling();
    private Dose dose = new Dose();

    public Scheduling getScheduling() { return scheduling; }
    public Dose getDose() { return dose; }

    public static class Scheduling {
        private int windowDays = 7;
        public int getWindowDays() { return windowDays; }
        public void setWindowDays(int windowDays) { this.windowDays = windowDays; }
    }

    public static class Dose {
        private int lateGraceMinutes = 30;
        private int missedGraceMinutes = 120;
        public int getLateGraceMinutes() { return lateGraceMinutes; }
        public void setLateGraceMinutes(int lateGraceMinutes) { this.lateGraceMinutes = lateGraceMinutes; }
        public int getMissedGraceMinutes() { return missedGraceMinutes; }
        public void setMissedGraceMinutes(int missedGraceMinutes) { this.missedGraceMinutes = missedGraceMinutes; }
    }
}
