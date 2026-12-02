package dev.yash.portfolio;

import android.content.*;
import android.net.Uri;
import android.print.*;
import android.util.Base64;
import android.webkit.*;
import org.json.JSONObject;
import java.io.*;

/** Export from the trusted top-level portfolio into Android's system file picker. */
final class WebFiles {
 final Studio owner;
 final String origin;
 WebMessagePort channel;
 File temporary; OutputStream output; String mime,name;
 boolean choosing;
 final String script;
 WebFiles(Studio owner,String origin) throws IOException {
  this.owner=owner;this.origin=origin;
  script=new String(Studio.bytes(owner.getAssets().open("mobile-files.js")),"UTF-8");
 }
 void attach(WebView view){
  closeChannel();Uri location=Uri.parse(view.getUrl());
  if(!origin.equals(location.getScheme()+"://"+location.getEncodedAuthority()))return;
  view.evaluateJavascript(script,ignored->{
   if(owner.web!=view)return;
   WebMessagePort[] pair=view.createWebMessageChannel();channel=pair[0];
   channel.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
    public void onMessage(WebMessagePort port,WebMessage message){
     try{
      JSONObject payload=new JSONObject(message.getData());
      switch(payload.optString("op")){
       case "print":
        ((PrintManager)owner.getSystemService(Context.PRINT_SERVICE)).print("Engineering portfolio",view.createPrintDocumentAdapter("Engineering portfolio"),null);break;
       case "start":
        if(choosing){reply(port,"busy");return;}
        clear();name=payload.optString("name","export").replaceAll("[\\\\/\\p{Cntrl}]","_");mime=payload.optString("mime","application/octet-stream");
        temporary=File.createTempFile("export-",".part",owner.getCacheDir());output=new FileOutputStream(temporary);break;
       case "chunk":
        if(output==null)throw new IOException("Export was interrupted.");
        output.write(Base64.decode(payload.getString("data"),Base64.DEFAULT));break;
       case "finish":
        if(output==null)throw new IOException("Export was interrupted.");
        output.close();output=null;choosing=true;
        owner.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE,name),31);break;
       case "cancel":clear();break;
       default:return;
      }
      reply(port,"ok");
     }catch(Exception ex){clear();reply(port,"error");owner.notifyUser("Could not export the document.");}
    }
   });
   view.postWebMessage(new WebMessage("portfolio-native-files",new WebMessagePort[]{pair[1]}),Uri.parse(origin));
  });
 }
 private void reply(WebMessagePort p,String value){p.postMessage(new WebMessage(value));}
 void deliver(Uri dest){
  File source=temporary;temporary=null;choosing=false;
  if(source==null)return;if(dest==null){source.delete();return;}
  owner.pool.execute(()->{try(InputStream in=new FileInputStream(source);OutputStream out=owner.getContentResolver().openOutputStream(dest,"wt")){
   Studio.copy(in,out);owner.runOnUiThread(()->owner.notifyUser("File saved."));
  }catch(Exception e){owner.runOnUiThread(()->owner.notifyUser("Could not save the file."));}finally{source.delete();}});
 }
 void closeChannel(){if(channel!=null){channel.close();channel=null;}if(!choosing)clear();}
 private void clear(){try{if(output!=null)output.close();}catch(IOException ignored){}output=null;if(temporary!=null)temporary.delete();temporary=null;choosing=false;}
}
