// Registro de erros do app no aparelho: guarda os últimos em "norte:errors" (aparecem na página de reparo)
// e envia uma cópia curta para o Supabase (tabela client_errors), para diagnóstico. Não envia dados do usuário.
import { PUBLIC_CONFIG } from "./publicConfig";

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || PUBLIC_CONFIG.supabaseUrl;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || PUBLIC_CONFIG.supabaseAnonKey;

/** Script que roda antes do React: pega erros mesmo quando o app não consegue abrir. */
export const ERROR_SCRIPT = `(function(){var sent=0;function rep(m,s){try{m=String(m||"erro").slice(0,1000);s=String(s||"").slice(0,4000);var l=[];try{l=JSON.parse(localStorage.getItem("norte:errors")||"[]")}catch(e){}l.unshift({at:new Date().toISOString(),url:location.pathname,message:m});localStorage.setItem("norte:errors",JSON.stringify(l.slice(0,10)));if(sent++<5&&navigator.onLine){fetch(${JSON.stringify(URL_BASE + "/rest/v1/client_errors")},{method:"POST",keepalive:true,headers:{apikey:${JSON.stringify(KEY)},"content-type":"application/json",prefer:"return=minimal"},body:JSON.stringify({url:location.pathname.slice(0,300),message:m,stack:s,user_agent:navigator.userAgent.slice(0,300)})}).catch(function(){})}}catch(e){}}window.__norteReport=rep;window.addEventListener("error",function(e){rep(e.message||(e.target&&e.target.src?"falha ao carregar "+e.target.src:"erro"),e.error&&e.error.stack)},true);window.addEventListener("unhandledrejection",function(e){var r=e.reason||{};rep("promessa: "+(r.message||r),r.stack)});})();`;

export function reportError(error: unknown) {
  const e = error as { message?: string; stack?: string; digest?: string };
  const fn = (window as unknown as { __norteReport?: (m: string, s?: string) => void }).__norteReport;
  fn?.(`tela: ${e?.message ?? String(error)}`, e?.stack);
}
