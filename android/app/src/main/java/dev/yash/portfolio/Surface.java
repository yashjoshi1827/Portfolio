package dev.yash.portfolio;

import android.content.Context;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.view.View;

/** Small native drawings stay sharp across display densities and font scales. */
final class Surface {
 static final int BACK=0xff10141c, CARD=0xff1b2230, EDGE=0xff344154, MINT=0xff8de8d6, LIGHT=0xffedf4fa, MUTED=0xffa6b8c9;
 static GradientDrawable panel(int fill,int edge,int radius,float density){
  GradientDrawable d=new GradientDrawable();d.setColor(fill);d.setCornerRadius(radius*density);
  if(edge!=0)d.setStroke(Math.max(1,Math.round(density)),edge);return d;
 }
 static final class Icon extends View {
  private final String name;private final int color;private final Paint p=new Paint(1);
  Icon(Context c,String name,int color){super(c);this.name=name;this.color=color;setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);}
  void line(Canvas c,float... xy){Path path=new Path();path.moveTo(xy[0],xy[1]);for(int i=2;i<xy.length;i+=2)path.lineTo(xy[i],xy[i+1]);c.drawPath(path,p);}
  protected void onDraw(Canvas c){c.save();float s=Math.min(getWidth(),getHeight())/26f;c.translate((getWidth()-26*s)/2,(getHeight()-26*s)/2);c.scale(s,s);
   p.setColor(color);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(1.65f);p.setStrokeCap(Paint.Cap.ROUND);p.setStrokeJoin(Paint.Join.ROUND);
   switch(name){case "Home":line(c,3,12,13,4,23,12);line(c,6,11,6,22,11,22,11,16,15,16,15,22,20,22,20,11);break;
   case "Lab":line(c,2,14,7,14,10,6,14,21,17,11,20,14,24,14);break;
   case "Projects":c.drawRoundRect(7,7,19,19,2,2,p);for(int i=9;i<=17;i+=4){c.drawLine(i,4,i,7,p);c.drawLine(i,19,i,22,p);c.drawLine(4,i,7,i,p);c.drawLine(19,i,22,i,p);}break;
   case "Library":line(c,4,5,4,21,9,21,9,5,4,5);line(c,12,5,12,21);line(c,15,6,19,5,23,20,19,21,15,6);break;
   default:c.drawRoundRect(4,6,22,21,2,2,p);line(c,9,6,9,4,17,4,17,6);line(c,8,12,11,15,17,10);break;}c.restore();}
 }
 static final class Trace extends View {
  private final Paint p=new Paint(1);
  Trace(Context c){super(c);setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);}
  protected void onDraw(Canvas c){float w=getWidth(),h=getHeight();p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(1);p.setColor(0xff334659);
   for(int i=0;i<12;i++)c.drawLine(w*i/11,0,w*i/11,h,p);for(int i=0;i<4;i++)c.drawLine(0,h*i/3,w,h*i/3,p);
   for(int n=0;n<2;n++){Path path=new Path();for(int x=0;x<=w;x+=2){double t=x/w;float y=(float)(h*(.54+.35*Math.sin(15*t+n*.85)*Math.exp(-1.8*t)));if(x==0)path.moveTo(x,y);else path.lineTo(x,y);}
    p.setColor(n==0?MINT:0xff9a93df);p.setStrokeWidth(getResources().getDisplayMetrics().density*(n==0?2:1));c.drawPath(path,p);}}
 }
}
