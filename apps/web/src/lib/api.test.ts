import { afterEach, describe, expect, it, vi } from "vitest";
import { isConflict, ApiError, setCsrf, webApi, type Entity } from "./api";
import { THEMES } from "./appearance";

afterEach(()=>{vi.unstubAllGlobals();setCsrf("");});
describe("UpexNote Web source contracts", () => {
  it("keeps exactly the 12 themes from Desktop v0.45", () => {
    expect(THEMES.map(x=>x[0])).toEqual([
      "light","github-light","dark","github-dark","one-dark","tokyo-night",
      "catppuccin","rose-pine","monokai-pro","nord","grafite","oled"
    ]);
  });
  it("surfaces concurrent revisions as conflicts", () => {
    expect(isConflict(new ApiError(409, { detail: "revision conflict" }))).toBe(true);
    expect(isConflict(new ApiError(401, { detail: "unauthorized" }))).toBe(false);
  });
});

describe("CSRF after development hot reload",()=>{
  it("recovers token from authenticated cookie on missing memory state",async()=>{
    const payload:Entity={id:"11",workspace_id:"ws",kind:"notebook.note",title:"QA",body:"teste",
      source_id:null,parent_id:null,attributes:{},revision:1,created_ms:1,updated_ms:1,deleted_ms:null};
    const requests:string[]=[];
    vi.stubGlobal("fetch",vi.fn(async(url:string,options:RequestInit)=>{
      const path=String(url);requests.push(path);
      if(path.endsWith("/auth/me"))
        return new Response(JSON.stringify({csrf:"token-fresh",user:{},workspaces:[]}),{status:200});
      const headers=new Headers(options?.headers);
      expect(headers.get("X-CSRF-Token")).toBe("token-fresh");
      return new Response(JSON.stringify(payload),{status:200});
    }));
    setCsrf("");
    const result=await webApi.update("ws",payload,{title:"QA",body:"teste atualizado"});
    expect(result.body).toBe("teste");
    expect(requests).toEqual(["/api/v1/auth/me","/api/v1/workspaces/ws/entities/11"]);
  });
  it("retries only a definitively rejected CSRF mutation",async()=>{
    const payload:Entity={id:"11",workspace_id:"ws",kind:"notebook.note",title:"QA",body:"final",
      source_id:null,parent_id:null,attributes:{},revision:2,created_ms:1,updated_ms:2,deleted_ms:null};
    const calls:string[]=[];
    vi.stubGlobal("fetch",vi.fn(async(url:string,options:RequestInit)=>{
      calls.push(String(url));
      if(String(url).endsWith("/auth/me"))
        return new Response(JSON.stringify({csrf:"fresh",user:{},workspaces:[]}),{status:200});
      const token=new Headers(options?.headers).get("X-CSRF-Token");
      return token==="stale"
        ?new Response(JSON.stringify({detail:"Token anti-CSRF ausente ou inválido"}),{status:403})
        :new Response(JSON.stringify(payload),{status:200});
    }));
    setCsrf("stale");
    const result=await webApi.update("ws",payload,{title:"QA",body:"final"});
    expect(result.revision).toBe(2);
    expect(calls).toEqual(["/api/v1/workspaces/ws/entities/11","/api/v1/auth/me",
      "/api/v1/workspaces/ws/entities/11"]);
  });
});
