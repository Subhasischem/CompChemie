package com.compchemie.studio;

import java.util.Set;

/** Pure JVM policy shared by the native update checker and its tests. */
final class UpdatePolicy {
 static final String RELEASES_URL = "https://github.com/Subhasischem/CompChemie/releases";
 static final String API_URL = "https://api.github.com/repos/Subhasischem/CompChemie/releases/latest";
 static int code(String tag) {
  if(tag==null || !tag.matches("android-v[0-9]{1,2}\\.[0-9]\\.[0-9]")) return -1;
  String[] p=tag.substring(9).split("\\.");
  return Integer.parseInt(p[0])*100+Integer.parseInt(p[1])*10+Integer.parseInt(p[2]);
 }
 static boolean newer(String tag, int current, boolean draft, boolean prerelease, Set<String> assets) {
  int v=code(tag);
  if(v<0 || draft || prerelease || assets==null ||
     !assets.contains("CompChemie-Studio-"+tag.substring(9)+"-release.apk") ||
     !assets.contains("SHA256SUMS.txt") || !assets.contains("signature.txt"))
   throw new IllegalArgumentException("Unexpected release");
  return v>current;
 }
 private UpdatePolicy() {}
}
