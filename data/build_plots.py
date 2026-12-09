"""Pod TW8 plot list, transcribed from the Block B floorplan PDFs
(Studios V6a, 1 bed V5, 2 bed V6a). One row per layout: type, sqm, sqft, plots by floor."""
import csv, re
LAYOUTS = [
 # type, sqm, sqft, "floor:plots; ..."   (* handed, ^ rotated to the one shown)
 ("Studio",25.0,269.5,"G:10,25,27;1:41,53,57;2:74,86,90;3:107,119,123;4:141,146,147,148;5:151,156,157,158;6:161,166,167,168;7:171,176,177,178"),
 ("Studio",25.0,269.5,"G:9,26;1:40,58,59;2:73,91,92;3:106,124,125;4:142,143;5:152,153;6:162,163;7:172,173"),
 ("Studio",25.1,269.8,"G:15*,16;1:46*,47;2:79*,80;3:112*,113"),
 ("Studio",25.4,273.6,"G:32"),
 ("Studio",27.5,296.5,"G:14;1:45;2:78;3:111"),
 ("Studio",27.5,295.8,"G:28;1:61;2:94;3:127"),
 ("Studio",27.6,296.7,"G:11;1:42;2:75;3:108"),
 ("Studio",27.5,295.8,"G:31;1:64;2:97;3:130"),
 ("1 Bed",36.9,397.5,"1:68;2:101;3:134;4:137"),
 ("1 Bed",36.6,394.2,"1:65;2:98;3:131;4:138"),
 ("1 Bed",37.0,397.9,"G:36;1:69;2:102;3:135"),
 ("1 Bed",37.0,398.1,"G:35"),
 ("1 Bed",37.0,398.3,"G:8;1:39;2:72;3:105"),
 ("1 Bed",37.0,398.7,"G:20;1:51;2:84;3:117"),
 ("1 Bed",37.3,401.8,"1:52*,60;2:85*,93;3:118*,126;4:144*,145;5:154*,155;6:164*,165;7:174*,175"),
 ("1 Bed",37.5,403.5,"G:17;1:48;2:81;3:114"),
 ("1 Bed",37.9,407.8,"LG:4"),
 ("1 Bed",39.4,423.8,"LG:3"),
 ("1 Bed",39.7,427.2,"G:21"),
 ("1 Bed",42.6,458.5,"LG:2"),
 ("1 Bed",44.4,477.5,"G:22"),
 ("2 Bed",57.6,620.0,"LG:5"),
 ("2 Bed",50.4,542.5,"G:7;1:38;2:71;3:104"),
 ("2 Bed",50.3,540.9,"G:6;1:37;2:70;3:103"),
 ("2 Bed",50.7,545.6,"G:29*,30;1:62*,63;2:95*,96;3:128*,129"),
 ("2 Bed",51.8,557.4,"1:54;2:87;3:120"),
 ("2 Bed",50.7,546.2,"G:12,13*;1:43,44*;2:76,77*;3:109,110*"),
 ("2 Bed",52.1,560.4,"G:19,34^;1:50,67^;2:83,100^;3:116,133^;4:136^"),
 ("2 Bed",52.1,560.6,"G:18,33^;1:49,66^;2:82,99^;3:115,132^;4:139^"),
 ("2 Bed",58.3,627.9,"G:24;1:56;2:89;3:122;4:140;5:150;6:160;7:170"),
 ("2 Bed",56.9,612.4,"G:23;1:55;2:88;3:121;4:149;5:159;6:169;7:179"),
 ("2 Bed",57.5,618.9,"LG:1"),
]
FLOOR = {"LG":"Lower Ground","G":"Ground","1":"1st","2":"2nd","3":"3rd","4":"4th","5":"5th","6":"6th","7":"7th"}
rows = []
for li,(t,sqm,sqft,spec) in enumerate(LAYOUTS,1):
    for part in spec.split(";"):
        f, plots = part.split(":")
        for p in plots.split(","):
            n = int(re.sub(r"\D","",p))
            note = "handed" if "*" in p else "rotated" if "^" in p else ""
            rows.append(dict(plot=n,type=t,beds={"Studio":0,"1 Bed":1,"2 Bed":2}[t],floor=FLOOR[f],sqm=sqm,sqft=sqft,layout=li,variant=note))
rows.sort(key=lambda r:r["plot"])
nums = [r["plot"] for r in rows]
dupes = sorted({n for n in nums if nums.count(n)>1}); missing = sorted(set(range(1,180))-set(nums))
print("rows",len(rows),"dupes",dupes,"missing",missing)
from collections import Counter; print(Counter(r["type"] for r in rows)); print(Counter(r["floor"] for r in rows))
with open("plots.csv","w",newline="") as fh:
    w=csv.DictWriter(fh,fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
