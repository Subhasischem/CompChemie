package com.compchemie.studio;

import java.util.Arrays;
import java.util.List;

/** Fixed destinations only. The site checks account and classroom permissions. */
final class StudioPages {
 static final String LESSONS = "account.html#my-lessons";
 static final String SCHOOL = "membership.html#availability-title";
 static final String EXAMS = "membership.html#entrance";
 static final String ACCOUNT = "account.html#account-ops";
 static final String ADMIN = "membership-admin.html";
 static final String TEACHER = "account.html?role=teacher";
 static final String SUPPORT = "membership.html#support";
 private static final List<String> PAGES = Arrays.asList(
   "index.html", "pwa.html", "classroom.html", "lab.html", "offline.html",
   "worksheet.html", "exam.html", "account.html",
   LESSONS, SCHOOL, EXAMS, ACCOUNT, ADMIN, TEACHER, SUPPORT);
 static String checked(String path) {
  if (!PAGES.contains(path)) throw new IllegalArgumentException("Unknown workspace");
  return path;
 }
 private StudioPages() {}
}
