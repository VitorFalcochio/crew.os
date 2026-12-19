"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/design-system/components/badge";
import { Button } from "@/design-system/components/button";
import { Field, Input, Select } from "@/design-system/components/field";
import { useDemo } from "@/features/demo/demo-provider";
import { DEFAULT_NVIDIA_MODEL, type APIProviderKey } from "@/agents/providers/provider-options";

interface ProviderView { provider: APIProviderKey; configured: boolean; model: string; source: "local" | "environment" }

export function APIProviderSection() {
  const { backendEnabled } = useDemo();
  const [view, setView] = useState<ProviderView>();
  const [provider, setProvider] = useState<APIProviderKey>("openai");
  const [model, setModel] = useState("");
  const [apiKey, setAPIKey] = useState("");
  const [busy, setBusy] = useState<"save" | "test" | "remove">();
  const [feedback, setFeedback] = useState("");
  const [unavailable, setUnavailable] = useState("");
  const refresh = useCallback(async () => {
    const response = await fetch("/api/settings/ai-provider", { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) { setUnavailable(payload.error ?? "Não foi possível carregar a configuração."); return; }
    setUnavailable(""); setView(payload); setProvider(payload.provider); setModel(payload.model);
  }, []);

  useEffect(() => {
    if (backendEnabled) return;
    const controller = new AbortController();
    void fetch("/api/settings/ai-provider", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      const payload = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) { setUnavailable(payload.error ?? "Não foi possível carregar a configuração."); return; }
      setView(payload); setProvider(payload.provider); setModel(payload.model);
    }).catch(() => { if (!controller.signal.aborted) setUnavailable("Não foi possível carregar a configuração. Recarregue a página para tentar novamente."); });
    return () => controller.abort();
  }, [backendEnabled]);

  async function act(action: "save" | "test" | "remove") {
    setBusy(action); setFeedback("");
    try {
      const response = await fetch("/api/settings/ai-provider", {
        method: action === "remove" ? "DELETE" : "POST",
        ...(action !== "remove" && { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, provider, model, apiKey }) }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Não foi possível concluir a solicitação.");
      setFeedback(payload.message);
      if (action !== "test") { setAPIKey(""); await refresh(); }
    } catch (error) { setFeedback(error instanceof Error ? error.message : "Não foi possível conectar ao servidor."); }
    finally { setBusy(undefined); }
  }

  const available = !backendEnabled && !unavailable;
  const configured = Boolean(view?.configured && view.provider === provider);
  return <section className="am-settings__section" id="provedor-api" aria-labelledby="provedor-api-title">
    <div className="am-settings__head">
      <h2 id="provedor-api-title">Provedor por API</h2>
      {view && <Badge tone={configured ? "success" : "neutral"}>{configured ? "Chave configurada" : "Não configurado"}</Badge>}
    </div>
    <p className="am-settings__note">Configure a inteligência artificial para testar as conversas da equipe. A chave fica protegida no servidor.</p>
    {backendEnabled ? <p className="am-settings__note">Neste ambiente conectado, o provedor é configurado pelo administrador no servidor.</p> : unavailable ? <p className="am-settings__note" role="status">{unavailable}</p> : !view ? <p className="am-settings__note" role="status">Carregando configuração…</p> : <form className="am-settings__provider-form" onSubmit={(event) => { event.preventDefault(); void act("save"); }}>
      <div className="am-settings__grid">
        <Field label="Provedor"><Select value={provider} disabled={Boolean(busy)} onChange={(event) => {
          const next = event.target.value as APIProviderKey;
          setProvider(next); setAPIKey(""); setFeedback("");
          setModel(view.provider === next ? view.model : next === "nvidia" ? DEFAULT_NVIDIA_MODEL : "");
        }}><option value="openai">OpenAI</option><option value="nvidia">NVIDIA / Nemotron</option></Select></Field>
        <Field label="Modelo" required hint={provider === "nvidia" ? "Use o identificador completo da NVIDIA (nvidia/…). Você pode editar o modelo sugerido." : "Informe o identificador disponível na sua conta. Será usado nas conversas e na interpretação dos pedidos."}><Input value={model} maxLength={160} placeholder={provider === "nvidia" ? "nvidia/…" : "Identificador do modelo"} onChange={(event) => setModel(event.target.value)} disabled={Boolean(busy)} /></Field>
        <Field label="Chave de API" required={!configured} hint={configured ? "Deixe em branco para manter a chave atual deste provedor." : provider === "nvidia" ? "Use uma chave NVIDIA API Catalog (nvapi-…)." : "Use uma chave da sua conta OpenAI."}><Input type="password" autoComplete="new-password" spellCheck={false} value={apiKey} maxLength={1024} placeholder={configured ? "Chave já configurada" : provider === "nvidia" ? "nvapi-…" : "sk-…"} onChange={(event) => setAPIKey(event.target.value)} disabled={Boolean(busy)} /></Field>
      </div>
      <p className="am-settings__note">Esta configuração vale para este ambiente de desenvolvimento local. {provider === "nvidia" ? "O teste consulta o catálogo NVIDIA; a primeira mensagem valida a chave e a geração." : "O teste verifica o acesso ao modelo."} As mensagens usam os limites e a cobrança da sua conta.</p>
      <div className="am-settings__save">
        {view.source === "local" && view.provider === provider && <Button type="button" variant="ghost" size="sm" disabled={Boolean(busy)} onClick={() => void act("remove")}>{busy === "remove" ? "Removendo…" : "Remover configuração local"}</Button>}
        <Button type="button" variant="secondary" size="sm" disabled={Boolean(busy) || !model.trim() || (!apiKey.trim() && !configured)} onClick={() => void act("test")}>{busy === "test" ? "Testando…" : "Testar conexão"}</Button>
        <Button type="submit" size="sm" disabled={Boolean(busy) || !model.trim() || (!apiKey.trim() && !configured)}>{busy === "save" ? "Salvando…" : "Salvar provedor"}</Button>
      </div>
    </form>}
    {available && feedback && <p className="am-settings__note" role="status" aria-live="polite">{feedback}</p>}
  </section>;
}
