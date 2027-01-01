package com.compchemie.studio;

import org.junit.Test;
import static org.junit.Assert.*;

public class StudioPagesTest {
 @Test public void separateWorkspaces() {
  for(String p : new String[]{"membership.html#availability-title","membership.html#entrance",
     "account.html#my-lessons","account.html#account-ops","membership.html#support",
     "membership-admin.html","account.html?role=teacher","index.html","account.html",
     "worksheet.html","exam.html","lab.html","offline.html","classroom.html","pwa.html"})
   assertEquals(p,StudioPages.checked(p));
 }
 @Test public void onlyExactRoutes() {
  for(String p : new String[]{null,"","https://example.invalid","//elsewhere.invalid","../account.html",
     "account.html?role=admin","membership.html#wrong","account.html#my-lessons?redirect=other"})
   assertThrows(IllegalArgumentException.class,()->StudioPages.checked(p));
 }
}
