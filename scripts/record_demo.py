"""Record real backend responses for the offline web demo (frontend/src/demo/demoServer.ts).

Usage, with the backend running on :8000:
    python scripts/record_demo.py frontend/public-demo/demo-data.json
then:  cd frontend && npm run build:demo
"""
import json, httpx, sys
B="http://127.0.0.1:8000"
c=httpx.Client(base_url=B, timeout=60)
# fresh account
r=c.post("/auth/signup",json={"full_name":"Demo User","email":"demo2@example.com","password":"password123","company_name":"Sharma Constructions"})
if r.status_code==409:
    r=c.post("/auth/login",json={"email":"demo2@example.com","password":"password123"})
auth=r.json(); tok=auth["access_token"]; c.headers["Authorization"]=f"Bearer {tok}"
S=str(__import__("pathlib").Path(__file__).resolve().parent.parent/"sample")+"/"
if not c.get("/projects").json():
    for f in ["bank_facilities","bank_guarantees","projects","ra_bills"]:
        c.post("/import/csv",files={"file":(f+".csv",open(S+f+".csv","rb"),"text/csv")})
t=c.post("/tender/upload",files={"file":("LOA_New_Project_20Cr.pdf",open(S+"LOA_New_Project_20Cr.pdf","rb"),"application/pdf")}).json()
tid=t["id"]
fields=[dict(f, verified=True) for f in t["fields"]]
t=c.put(f"/tender/{tid}/fields",json={"fields":fields}).json()
# mark onboarding done
c.put("/onboarding",json={"onboarding_completed":True,"onboarding_step":4})
out={"tender_id":tid,"auth":{k:v for k,v in auth.items() if k!="access_token"}}
for p in ["/auth/me","/onboarding","/settings","/dashboard","/projects","/ra-bills","/bank-facilities","/bank-guarantees","/alerts","/alerts?include_dismissed=true","/health"]:
    out[p]=c.get(p).json()
out["tender"]=t
base={f["field_name"]:f["value"] for f in t["fields"]}
def key(d,co,mob,pt,cc,bg): return f"{d}|{co}|{mob}|{pt}|{round(cc)}|{round(bg)}"
sims={}; rev={}
def run(d,co,changes=None):
    changes=changes or {}
    body={"scenario":{"delay_days":d,"cost_overrun_pct":co},
          "additional_cc_od_limit":float(changes.get("additional_cc_od_limit",0) or 0),
          "additional_bg_limit":float(changes.get("additional_bg_limit",0) or 0)}
    mob=changes.get("mobilisation_advance_pct",base["mobilisation_advance_pct"]); pt=changes.get("payment_terms_days",base["payment_terms_days"])
    if "mobilisation_advance_pct" in changes or "payment_terms_days" in changes:
        body["tender_fields"]=[dict(f,value=mob if f["field_name"]=="mobilisation_advance_pct" else pt if f["field_name"]=="payment_terms_days" else f["value"]) for f in t["fields"]]
    else: body["tender_id"]=tid
    res=c.post("/simulate",json=body).json()
    sims[key(d,co,mob,pt,body["additional_cc_od_limit"],body["additional_bg_limit"])]=res
    return res
for d in [0,30,60,90]:
    for co in range(0,11):
        res=run(d,co)
        rev[f"{d}|{co}"]=c.post("/simulate/reverse",json={"tender_id":tid,"scenario":{"delay_days":d,"cost_overrun_pct":co}}).json()
        for l in (res.get("close_gap") or {}).get("levers",[]):
            if l["sufficient"]: run(d,co,l["apply_changes"])
out["sims"]=sims; out["reverse"]=rev; out["base"]={"mob":base["mobilisation_advance_pct"],"pt":base["payment_terms_days"]}
def norm(k): return "|".join(f"{float(x):g}" for x in k.split("|"))
out["sims"]={norm(k):v for k,v in out["sims"].items()}; out["reverse"]={norm(k):v for k,v in out["reverse"].items()}
json.dump(out,open(sys.argv[1],"w"),separators=(",",":"))
print(tid,len(sims),len(rev))
