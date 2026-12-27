// Classic ESP32 DevKit (esp32dev). See README before connecting hardware.
#include <Arduino.h>
#include <Wire.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <VL53L0X.h>
#include <algorithm>
#define USE_SCALE 0
#define USE_LID_SWITCH 0  // Set to 1 only after fitting the dry contact on GPIO27
const int LID_PIN = 27;
bool lidOpen() {
#if USE_LID_SWITCH
  return digitalRead(LID_PIN) == HIGH;
#else
  return false;
#endif
}
#if USE_SCALE
#include <HX711.h>
HX711 scale;
const float COUNTS_PER_KG = 1.0f;  // Replace with a measured signed value before use
#endif

const char* SSID = "YOUR_WIFI";
const char* PASS = "YOUR_PASSWORD";
const char* URL = "http://192.168.1.10:5050/api/readings";
const char* KEY = "PASTE_DEVICE_KEY";
const int TRIG_PIN=18, ECHO_PIN=19;
const float HEIGHT=100, EMPTY_US=100, EMPTY_TOF=100;
VL53L0X tof;
bool tofReady=false;
uint32_t bootId,sequenceNo=0,lastSample=0,lastSend=0,lastJoin=0;
String queueData[60];
uint32_t sampledAt[60];
int head=0,queued=0;

bool startToF(){
  tof.setTimeout(200);
  if (!tof.init()) return false;
  tof.startContinuous(60);
  return true;
}
float ultrasound(){
  digitalWrite(TRIG_PIN,LOW); delayMicroseconds(3);
  digitalWrite(TRIG_PIN,HIGH); delayMicroseconds(10);
  digitalWrite(TRIG_PIN,LOW);
  unsigned long echo=pulseIn(ECHO_PIN,HIGH,25000UL);
  return echo ? echo*0.01715f : -1;
}
float tofCm(){
  if(!tofReady) return -1;
  uint16_t mm=tof.readRangeContinuousMillimeters();
  if(tof.timeoutOccurred() || mm>=8190){tofReady=false;return -1;}
  return mm/10.0f;
}
int toFill(float* x,float empty){
  float keep[5];int count=0;
  for(int j=0;j<5;j++)if(x[j]>=2&&x[j]<=empty)keep[count++]=x[j];
  if(count<3)return -1;
  std::sort(keep,keep+count);
  float med=(keep[(count-1)/2]+keep[count/2])/2;
  return constrain((int)roundf((empty-med)*100/HEIGHT),0,100);
}
void acquire(){
  if(queued==60){Serial.println("Buffer full. Sampling paused.");return;}
  if(!tofReady)tofReady=startToF();
  JsonDocument doc;
  doc["id"]=1;
  doc["packet"]=String(bootId,HEX)+"-"+String(++sequenceNo);
  const uint32_t sampled = millis();
  doc["deviceMs"]=sampled;
  bool openDuringRead=lidOpen();
  doc["h"]=HEIGHT;doc["a"]=EMPTY_US;doc["b"]=EMPTY_TOF;
  JsonArray u=doc["u"].to<JsonArray>(), v=doc["v"].to<JsonArray>();
  float us[5],ir[5];
  for(int j=0;j<5;j++){
    openDuringRead |= lidOpen();
    us[j]=openDuringRead ? -1 : ultrasound();
    ir[j]=openDuringRead ? -1 : tofCm();
    openDuringRead |= lidOpen();
    u.add(us[j]);v.add(ir[j]);delay(80);
  }
  int x=toFill(us,EMPTY_US),y=toFill(ir,EMPTY_TOF);
  openDuringRead |= lidOpen();
#if USE_LID_SWITCH
  doc["lidOpen"]=openDuringRead;
#endif
  if(openDuringRead){
    u.clear(); v.clear();
    doc["provisional"]="LID_OPEN";
  }
  else if(x<0||y<0)doc["provisional"]="SENSOR_ERROR";
  else{
    int fill=(x+y+1)/2;
    doc["estimate"]=fill;
    doc["provisional"]=abs(x-y)>15||fill>=96?"NEEDS_VERIFICATION":fill>=70?"FULL":"NORMAL";
  }
#if USE_SCALE
  if(scale.wait_ready_timeout(300)){
    float kg=scale.get_units(3);
    if(kg>=0&&kg<=1000) doc["weight"]=kg;
  }
#endif
  String body;serializeJson(doc,body);Serial.println(body);
  sampledAt[(head+queued)%60]=sampled;
  queueData[(head+queued)%60]=body;queued++;
}
void deliver(){
  if(!queued||WiFi.status()!=WL_CONNECTED)return;
  WiFiClient client;
  HTTPClient http;
  if(!http.begin(client,URL))return;
  http.setTimeout(5000);
  http.addHeader("Content-Type","application/json");
  http.addHeader("X-Bin-Key",KEY);
  JsonDocument outgoing;
  if(deserializeJson(outgoing,queueData[head])) {http.end();return;}
  // Use elapsed uptime so queued samples keep their age even without an RTC.
  outgoing["ageMs"]=(uint32_t)(millis()-sampledAt[head]);
  outgoing["rssi"]=WiFi.RSSI();
  outgoing["pending"]=queued-1;
  String payload; serializeJson(outgoing,payload);
  int code=http.POST(payload);
  Serial.printf("HTTP %d, queued %d\n",code,queued);
  if(code>=200 && code<300){
    Serial.println(http.getString());
    queueData[head]="";head=(head+1)%60;queued--;
  }
  http.end();
}
void setup(){
  Serial.begin(115200);
#if USE_LID_SWITCH
  pinMode(LID_PIN,INPUT_PULLUP);
#endif
  pinMode(TRIG_PIN,OUTPUT);pinMode(ECHO_PIN,INPUT);
  Wire.begin(21,22);tofReady=startToF();
#if USE_SCALE
  scale.begin(32,33);scale.set_scale(COUNTS_PER_KG);
  if(scale.wait_ready_timeout(1500))scale.tare();
#endif
  WiFi.mode(WIFI_STA);WiFi.setAutoReconnect(true);WiFi.begin(SSID,PASS);
  bootId=esp_random();
  Serial.println("Send T for a new sensor sample or D for device diagnostics.");
  acquire();lastSample=millis();
}
void loop(){
  if(Serial.available()){
    int cmd=Serial.read();
    if(cmd=='T'||cmd=='t'){acquire();lastSample=millis();}
    if(cmd=='D'||cmd=='d'){
      Serial.printf("WiFi %s | RSSI %d dBm | queue %d/60 | ToF %s | lid %s\n",
        WiFi.status()==WL_CONNECTED?"connected":"offline", (int)WiFi.RSSI(), queued,
        tofReady?"ready":"check", !USE_LID_SWITCH?"disabled":lidOpen()?"open":"closed");
    }
  }
  uint32_t t=millis();
  if(t-lastJoin>=15000&&WiFi.status()!=WL_CONNECTED){lastJoin=t;WiFi.reconnect();}
  if(t-lastSample>=15000){lastSample=t;acquire();}
  if(t-lastSend>=2000){lastSend=t;deliver();}
  delay(25);
}
