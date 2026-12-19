package com.compchemie.studio;

import java.math.BigInteger;
import java.util.Set;
import java.util.regex.Pattern;

/** Stable three-component semantic versions; Android versionCode is independent. */
final class UpdatePolicy {
 static final String RELEASES_URL = "https://github.com/Subhasischem/CompChemie/releases";
 static final String API_URL = "https://api.github.com/repos/Subhasischem/CompChemie/releases/latest";
 private static final String PREFIX = "android-v";
 private static final Pattern STABLE = Pattern.compile("(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)");
 static int compare(String left, String right) {
  if (!valid(left) || !valid(right)) throw new IllegalArgumentException("Invalid stable version");
  String[] a=left.split("\\."), b=right.split("\\.");
  for(int i=0;i<3;i++){
   int c=new BigInteger(a[i]).compareTo(new BigInteger(b[i]));
   if(c!=0)return c;
  }
  return 0;
 }
 private static boolean valid(String version) {
  return version != null && version.length() <= 128 && STABLE.matcher(version).matches();
 }
 static boolean newer(String tag, String current, boolean draft, boolean prerelease, Set<String> assets) {
  if(tag==null || !tag.startsWith(PREFIX) || !valid(tag.substring(PREFIX.length())) ||
     draft || prerelease || assets==null ||
     !assets.contains("CompChemie-Studio-"+tag.substring(PREFIX.length())+"-release.apk") ||
     !assets.contains("SHA256SUMS.txt") || !assets.contains("signature.txt"))
   throw new IllegalArgumentException("Unexpected release");
  return compare(tag.substring(PREFIX.length()),current)>0;
 }
 private UpdatePolicy() {}
}
