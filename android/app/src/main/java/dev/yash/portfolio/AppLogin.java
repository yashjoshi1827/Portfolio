package dev.yash.portfolio;

import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import java.io.*;
import java.net.*;
import java.util.*;
import org.json.JSONObject;

/** The system browser only receives a Google consent URL. The initiating cookie
 * and PKCE proof stay in the app's jar during the round trip. */
final class AppLogin {
 private final Studio app;
 private final CookieManager jar=CookieManager.getInstance();
 private final SharedPreferences pending;
 private final String site;
 private boolean busy;
 boolean busy(){return busy;}
 private int generation;
 AppLogin(Studio owner){
  app=owner; site=app.origin(); pending=app.getSharedPreferences("oauth-return",Context.MODE_PRIVATE);
  jar.setAcceptCookie(true);
 }
 void clear(){
  generation++;busy=false;pending.edit().clear().apply();
  jar.removeAllCookies(null);jar.flush();
 }
 void password(String loginId,String password){
  if(loginId.trim().isEmpty()||password.isEmpty()){app.message("Enter your login ID and password.");return;}
  try{request("password-login",new JSONObject().put("loginId",loginId.trim()).put("password",password),null);}
  catch(Exception e){app.message("Check your ID and password.");}
 }
 void start(String action){
  if(!Arrays.asList("login","recover","folders","member-drive","gmail-connect").contains(action))return;
  request(action,action.equals("gmail-connect")?new JSONObject():null,null);
 }
 boolean accept(Uri uri){
  if(uri==null)return false;
  Uri response=uri;
  if((site+"/mobile/open").equals(uri.buildUpon().clearQuery().fragment(null).build().toString())&&uri.getFragment()!=null){
   response=Uri.parse("personalworkspace://auth/return?"+uri.getEncodedFragment());
  }
  if(!"personalworkspace".equals(response.getScheme())||!"auth".equals(response.getEncodedAuthority())||!"/return".equals(response.getPath()))return false;
  String state=response.getQueryParameter("state"),ticket=response.getQueryParameter("return");
  String callback=pending.getString("callback","");
  if(state==null||!state.equals(pending.getString("state",""))||!state.matches("pw41\\.[\\w-]{43}")||
    ticket==null||!ticket.matches("[\\w-]{40,5000}")||System.currentTimeMillis()>=pending.getLong("until",0)||
    !Arrays.asList("callback","gmail-callback").contains(callback)){
   app.message("This sign-in link has expired. Start again in the app.");return true;
  }
  if(!busy)request(callback,null,ticket);
  return true;
 }
 private void request(String action,JSONObject form,String returned){
  if(busy||app.linking)return;
  busy=true;
  int attempt=++generation;
  app.message(form!=null&&returned==null?"Connecting…":"Waiting for Google…");
  // A new password login never inherits a previous workspace session.
  if(action.equals("password-login")||action.equals("login")||action.equals("recover")){
   pending.edit().clear().apply();
   jar.removeAllCookies(ignored->{
    if(attempt==generation)send(action,form,returned,null,attempt);
   });
  }else send(action,form,returned,jar.getCookie(site+"/"),attempt);
 }
 private void send(String action,JSONObject form,String returned,String cookies,int attempt){
  app.pool.execute(()->{
   HttpURLConnection c=null;
   try{
    c=(HttpURLConnection)new URL(site+"/api/portfolio?action="+action).openConnection();
    c.setInstanceFollowRedirects(false);c.setUseCaches(false);
    c.setConnectTimeout(15000);c.setReadTimeout(50000);
    c.setRequestProperty("Origin",site);
    c.setRequestProperty("X-Workspace-Android","4.1");
    if(cookies!=null)c.setRequestProperty("Cookie",cookies);
    if(returned!=null)c.setRequestProperty("X-Workspace-Return",returned);
    if(form!=null){
     c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");
     try(OutputStream out=c.getOutputStream()){out.write(form.toString().getBytes("UTF-8"));}
    }
    int status=c.getResponseCode();
    List<String> set=new ArrayList<>();
    for(Map.Entry<String,List<String>> h:c.getHeaderFields().entrySet())
     if("set-cookie".equalsIgnoreCase(h.getKey()))set.addAll(h.getValue());
    if(status>=400){
     InputStream error=c.getErrorStream();
     String msg=error==null?"":Studio.obj(new String(Studio.bytes(error),"UTF-8")).optString("error","");
     fail(attempt,msg.isEmpty()?"Sign-in failed. Check your connection and try again.":msg);return;
    }
    final String destination;
    if(action.equals("password-login")){
     if(status!=200||!new JSONObject(new String(Studio.bytes(c.getInputStream()),"UTF-8")).optBoolean("ok")||
        !set.stream().anyMatch(v->v.startsWith("admin=member-")))throw new IOException();
     destination=site+"/#tools/today";
    }else if(action.equals("gmail-connect")){
     destination=new JSONObject(new String(Studio.bytes(c.getInputStream()),"UTF-8")).getString("url");
    }else{
     destination=c.getHeaderField("Location");
     if(destination==null||(status!=302&&status!=303))throw new IOException();
    }
    app.runOnUiThread(()->store(set,0,attempt,()->finish(action,destination,attempt)));
   }catch(Exception e){fail(attempt,"Couldn’t complete sign-in. Check your connection and try again.");}
   finally{if(c!=null)c.disconnect();}
  });
 }
 private void store(List<String> cookies,int i,int attempt,Runnable next){
  if(attempt!=generation||app.isDestroyed()||app.isFinishing())return;
  if(i==cookies.size()){jar.flush();next.run();return;}
  String value=cookies.get(i);
  jar.setCookie(site+"/",value,accepted->{
   if(!accepted&&!value.contains("Max-Age=0")){fail(attempt,"Couldn’t save the session. Enable cookies and try again.");return;}
   store(cookies,i+1,attempt,next);
  });
 }
 private void finish(String action,String url,int attempt){
  busy=false;
  if(action.equals("password-login")||action.endsWith("callback")){
   pending.edit().clear().apply();
   if(!url.startsWith(site+"/#")){fail(attempt,"Unexpected sign-in response.");return;}
   String route=url.substring(site.length()+2);
   if(route.contains("?drive=")&&!app.signedIn){
    app.message(route.endsWith("denied")||route.endsWith("cancelled")?"Google sign-in cancelled.":"Couldn’t sign in with Google. Try again or check the site’s Google settings.");return;
   }
   app.enter(route);
   return;
  }
  Uri auth=Uri.parse(url);
  String token=auth.isHierarchical()?auth.getQueryParameter("state"):null;
  if(!"https".equals(auth.getScheme())||!"accounts.google.com".equals(auth.getEncodedAuthority())||
    !"/o/oauth2/v2/auth".equals(auth.getPath())||token==null||!token.matches("pw41\\.[\\w-]{43}")){
   fail(attempt,"Update the website to Personal Workspace 4.1 before using Google on this phone.");return;
  }
  pending.edit().putString("state",token).putLong("until",System.currentTimeMillis()+600000)
   .putString("callback",action.equals("gmail-connect")?"gmail-callback":"callback").apply();
  Intent open=new Intent(Intent.ACTION_VIEW,auth).addCategory(Intent.CATEGORY_BROWSABLE);
  Bundle options=new Bundle();options.putBinder("android.support.customtabs.extra.SESSION",null);open.putExtras(options);
  try{app.startActivity(open);}catch(ActivityNotFoundException missing){fail(attempt,"A browser is required for Google sign-in.");}
 }
 private void fail(int attempt,String text){
  app.runOnUiThread(()->{if(attempt==generation&&!app.isDestroyed()){busy=false;app.message(text);}});
 }
}
