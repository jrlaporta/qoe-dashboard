import DashboardLayout from "@/components/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Gauge,
  Info,
  Loader2,
  RefreshCw,
  Upload,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

const currencyLike = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat("pt-BR");

function monthLabel(month: string | null) {
  if (!month) return "Sem dados";
  const date = new Date(`${month}-01T00:00:00Z`);
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(date).replace(/^./, char => char.toUpperCase());
}

function score(value: number | null | undefined) {
  return value === null || value === undefined ? "—" : currencyLike.format(value);
}

function delta(value: number | null | undefined) {
  if (value === null || value === undefined) return { text: "Sem histórico", tone: "neutral" as const };
  return { text: `${value > 0 ? "+" : ""}${currencyLike.format(value)} pts`, tone: value > 0.1 ? "positive" as const : value < -0.1 ? "negative" as const : "neutral" as const };
}

function Delta({ value }: { value: number | null | undefined }) {
  const result = delta(value);
  const Icon = result.tone === "positive" ? ArrowUpRight : result.tone === "negative" ? ArrowDownRight : Info;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${result.tone === "positive" ? "text-emerald-600" : result.tone === "negative" ? "text-rose-600" : "text-slate-500"}`}>
      <Icon className="h-3.5 w-3.5" /> {result.text}
    </span>
  );
}

function MetricCard({ label, value, hint, icon, accent }: { label: string; value: string; hint?: React.ReactNode; icon: React.ReactNode; accent: string }) {
  return (
    <Card className="overflow-hidden border-slate-200/80 shadow-sm">
      <CardContent className="relative p-5">
        <div className={`absolute inset-y-0 left-0 w-1 ${accent}`} />
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">{label}</p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-[#0B3558]">{value}</p>
            {hint && <div className="mt-2">{hint}</div>}
          </div>
          <div className="rounded-xl bg-slate-100 p-2.5 text-[#0B3558]">{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function statusTone(status: string) {
  if (status === "em recuperação" || status === "recuperada") return "success";
  if (status === "piorando") return "warning";
  if (status === "nova ofensora" || status === "ofensora") return "danger";
  return "neutral";
}

function StatusBadge({ status }: { status: string }) {
  const tone = statusTone(status);
  const styles = {
    success: "border-emerald-200 bg-emerald-50 text-emerald-700",
    warning: "border-amber-200 bg-amber-50 text-amber-700",
    danger: "border-rose-200 bg-rose-50 text-rose-700",
    neutral: "border-slate-200 bg-slate-50 text-slate-600",
  };
  return <Badge variant="outline" className={`whitespace-nowrap font-semibold ${styles[tone]}`}>{status}</Badge>;
}

function exportCsv(items: Array<Record<string, unknown>>, filename: string) {
  const headers = ["Cidade", "Porta", "Nota atual", "Nota anterior", "Variação diária", "Média 7 dias", "Média 7 dias anteriores", "Variação semanal", "Status"];
  const rows = items.map(item => [item.city, item.port, item.currentScore, item.previousScore, item.dailyDelta, item.weeklyAverage, item.previousWeeklyAverage, item.weeklyDelta, item.status]);
  const csv = [headers, ...rows].map(row => row.map(value => `"${String(value ?? "").replaceAll('"', '""')}"`).join(";")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function Home() {
  const dashboard = trpc.qoe.dashboard.useQuery({});
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<"daily" | "weekly">("daily");
  const [showUpload, setShowUpload] = useState(false);
  const [referenceMonth, setReferenceMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (dashboard.data?.latestDay && !selectedDay) setSelectedDay(dashboard.data.latestDay);
    if (dashboard.data?.referenceMonth) setReferenceMonth(dashboard.data.referenceMonth);
  }, [dashboard.data?.latestDay, dashboard.data?.referenceMonth, selectedDay]);

  const details = trpc.qoe.details.useQuery(
    { dayKey: selectedDay ?? "2000-01-01", city: selectedCity },
    { enabled: Boolean(selectedDay) },
  );

  const chartData = useMemo(() => {
    if (!dashboard.data?.daily) return [];
    return dashboard.data.daily.map((item, index, source) => {
      const currentDay = item.dayKey;
      const seven = source.slice(Math.max(0, index - 6), index + 1).map(row => row.average).filter((value): value is number => value !== null);
      const previous = source.slice(Math.max(0, index - 13), Math.max(0, index - 6)).map(row => row.average).filter((value): value is number => value !== null);
      return { ...item, weekly: seven.length ? seven.reduce((sum, value) => sum + value, 0) / seven.length : null, previousWeekly: previous.length ? previous.reduce((sum, value) => sum + value, 0) / previous.length : null, currentDay };
    });
  }, [dashboard.data?.daily]);

  if (dashboard.isLoading) {
    return <DashboardLayout><div className="flex min-h-[70vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-[#0B3558]" /></div></DashboardLayout>;
  }

  const data = dashboard.data;
  const kpis = data?.kpis;

  return (
    <DashboardLayout>
      <div className="min-h-screen bg-[#f6f8fb] -m-4 p-5 md:p-8">
        <header className="mx-auto flex max-w-[1500px] flex-col gap-5 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#0B3558]"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Janela operacional ativa</div>
            <h1 className="text-3xl font-extrabold tracking-tight text-[#0B3558] md:text-4xl">Evolução QOE</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-500">Identifique onde a performance caiu e priorize as portas que precisam de atenção.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-right shadow-sm">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Período analisado</p>
              <p className="mt-0.5 flex items-center gap-2 text-sm font-bold text-[#0B3558]"><CalendarDays className="h-4 w-4" /> {monthLabel(data?.referenceMonth ?? null)}</p>
            </div>
            <Button onClick={() => setShowUpload(value => !value)} className="gap-2 bg-[#0B3558] shadow-sm hover:bg-[#164d78]"><Upload className="h-4 w-4" /> Atualizar planilha</Button>
          </div>
        </header>

        {showUpload && (
          <section className="mx-auto mt-5 max-w-[1500px] rounded-2xl border border-[#b9cee1] bg-[#eef6fb] p-5 shadow-sm">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div><h2 className="font-bold text-[#0B3558]">Importar dados do mês</h2><p className="mt-1 text-sm text-slate-600">A planilha atualiza somente o mês informado. O histórico anterior permanece salvo.</p></div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <label className="text-xs font-bold text-slate-600">Mês de referência<input type="month" value={referenceMonth} onChange={event => setReferenceMonth(event.target.value)} className="mt-1 block h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium" /></label>
                <input ref={fileInput} type="file" accept=".xlsx,.xls" className="hidden" onChange={event => setFile(event.target.files?.[0] ?? null)} />
                <Button variant="outline" onClick={() => fileInput.current?.click()} className="h-10 gap-2 bg-white"><FileSpreadsheet className="h-4 w-4 text-emerald-600" /> {file?.name ?? "Selecionar Excel"}</Button>
                <Button disabled={!file || !referenceMonth || uploading} onClick={async () => {
                  if (!file) return;
                  setUploading(true);
                  const body = new FormData(); body.append("file", file); body.append("referenceMonth", referenceMonth);
                  try {
                    const response = await fetch("/api/qoe/import", { method: "POST", body, credentials: "include" });
                    const result = await response.json() as { ok?: boolean; error?: string; valuesProcessed?: number; warnings?: string[] };
                    if (!response.ok) throw new Error(result.error ?? "Falha na importação.");
                    toast.success(`Importação concluída: ${integer.format(result.valuesProcessed ?? 0)} valores processados.`);
                    if (result.warnings?.length) toast.warning(result.warnings.join(" "));
                    setShowUpload(false); setFile(null); await dashboard.refetch();
                  } catch (error) { toast.error(error instanceof Error ? error.message : "Falha na importação."); }
                  finally { setUploading(false); }
                }} className="h-10 gap-2 bg-[#0B3558]">{uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Processar</Button>
              </div>
            </div>
          </section>
        )}

        {!data || !kpis ? (
          <EmptyState onUpload={() => setShowUpload(true)} />
        ) : (
          <main className="mx-auto max-w-[1500px] space-y-5 pt-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <MetricCard label="QOE médio atual" value={score(kpis.average)} hint={<Delta value={kpis.dailyDelta} />} icon={<Gauge className="h-5 w-5" />} accent="bg-[#0B3558]" />
              <MetricCard label="Variação semanal" value={score(kpis.weeklyAverage)} hint={<Delta value={kpis.weeklyDelta} />} icon={<RefreshCw className="h-5 w-5" />} accent="bg-amber-400" />
              <MetricCard label="Portas monitoradas" value={integer.format(kpis.totalPorts)} hint={<span className="text-xs text-slate-500">No último dia disponível</span>} icon={<FileSpreadsheet className="h-5 w-5" />} accent="bg-slate-400" />
              <MetricCard label="Portas ofensoras" value={integer.format(kpis.offenders)} hint={<span className="text-xs font-semibold text-rose-600">{currencyLike.format(kpis.offenderRate)}% abaixo de 80</span>} icon={<AlertTriangle className="h-5 w-5" />} accent="bg-rose-500" />
              <MetricCard label="Última atualização" value={data.latestImport ? new Date(data.latestImport.importedAt).toLocaleDateString("pt-BR") : "—"} hint={<span className="text-xs text-slate-500">{data.latestImport?.sourceFilename ?? "Nenhum arquivo"}</span>} icon={<CheckCircle2 className="h-5 w-5" />} accent="bg-emerald-500" />
            </div>

            <Card className="border-slate-200/80 shadow-sm">
              <CardHeader className="flex flex-col gap-3 border-b border-slate-100 pb-4 md:flex-row md:items-center md:justify-between">
                <div><CardTitle className="text-lg text-[#0B3558]">Trajetória da nota média</CardTitle><p className="mt-1 text-xs text-slate-500">A linha tracejada marca o limite de 80 pontos.</p></div>
                <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-bold"><button onClick={() => setChartMode("daily")} className={`rounded-md px-3 py-1.5 ${chartMode === "daily" ? "bg-white text-[#0B3558] shadow-sm" : "text-slate-500"}`}>Diária</button><button onClick={() => setChartMode("weekly")} className={`rounded-md px-3 py-1.5 ${chartMode === "weekly" ? "bg-white text-[#0B3558] shadow-sm" : "text-slate-500"}`}>Média 7 dias</button></div>
              </CardHeader>
              <CardContent className="p-4 md:p-6"><div className="h-[300px] w-full"><ResponsiveContainer width="100%" height="100%"><LineChart data={chartData} margin={{ top: 10, right: 18, left: -18, bottom: 0 }}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="day" tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} /><YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} /><Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 8px 24px rgba(15, 23, 42, .08)" }} formatter={(value) => [score(typeof value === "number" ? value : null), chartMode === "daily" ? "QOE médio" : "Média 7 dias"]} labelFormatter={label => `Dia ${label}`} /><ReferenceLine y={80} stroke="#f59e0b" strokeDasharray="5 5" label={{ value: "80", position: "insideTopRight", fill: "#b45309", fontSize: 11 }} /><Line type="monotone" dataKey={chartMode === "daily" ? "average" : "weekly"} stroke="#0B3558" strokeWidth={3} dot={{ r: 3, fill: "#0B3558", strokeWidth: 0 }} activeDot={{ r: 5 }} connectNulls /></LineChart></ResponsiveContainer></div></CardContent>
            </Card>

            <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
              <Card className="border-slate-200/80 shadow-sm"><CardHeader className="border-b border-slate-100 pb-4"><div className="flex items-start justify-between gap-3"><div><CardTitle className="text-lg text-[#0B3558]">Cidades em queda</CardTitle><p className="mt-1 text-xs text-slate-500">Clique em uma cidade para abrir suas portas prioritárias.</p></div><span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-600">{data.citySummaries.length} cidades</span></div></CardHeader><CardContent className="p-0"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500"><tr><th className="px-5 py-3">Cidade</th><th className="px-3 py-3">QOE</th><th className="px-3 py-3">Dia</th><th className="px-3 py-3">Semana</th><th className="px-5 py-3 text-right">Ofensores</th></tr></thead><tbody className="divide-y divide-slate-100">{data.citySummaries.slice(0, 12).map(city => <tr key={city.city} onClick={() => setSelectedCity(city.city === selectedCity ? null : city.city)} className={`cursor-pointer transition-colors hover:bg-sky-50 ${selectedCity === city.city ? "bg-sky-50" : ""}`}><td className="px-5 py-3.5 font-bold text-[#0B3558]">{city.city}<ChevronRight className="ml-1 inline h-3.5 w-3.5 text-slate-400" /></td><td className="px-3 py-3.5 font-bold text-slate-700">{score(city.average)}</td><td className="px-3 py-3.5"><Delta value={city.dailyDelta} /></td><td className="px-3 py-3.5"><Delta value={city.weeklyDelta} /></td><td className="px-5 py-3.5 text-right"><span className="font-bold text-rose-600">{city.offenders}</span><span className="ml-1 text-xs text-slate-400">({currencyLike.format(city.offenderRate)}%)</span></td></tr>)}</tbody></table></div></CardContent></Card>

              <Card className="border-slate-200/80 shadow-sm"><CardHeader className="border-b border-slate-100 pb-4"><div className="flex items-start justify-between gap-3"><div><CardTitle className="text-lg text-[#0B3558]">Portas prioritárias</CardTitle><p className="mt-1 text-xs text-slate-500">Ofensoras e maiores quedas no último dia disponível.</p></div><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">Limite: 80</span></div></CardHeader><CardContent className="p-0"><div className="max-h-[430px] overflow-y-auto"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-slate-50 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500"><tr><th className="px-5 py-3">Porta</th><th className="px-3 py-3">QOE</th><th className="px-3 py-3">Dia</th><th className="px-5 py-3 text-right">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{data.topPorts.slice(0, 12).map(port => <tr key={`${port.city}-${port.port}`} onClick={() => setSelectedCity(port.city)} className="cursor-pointer hover:bg-sky-50"><td className="px-5 py-3.5"><div className="font-bold text-[#0B3558]">{port.port}</div><div className="text-xs text-slate-400">{port.city}</div></td><td className="px-3 py-3.5 font-bold text-rose-600">{score(port.currentScore)}</td><td className="px-3 py-3.5"><Delta value={port.dailyDelta} /></td><td className="px-5 py-3.5 text-right"><StatusBadge status={port.status} /></td></tr>)}</tbody></table></div></CardContent></Card>
            </div>

            <Card className="border-slate-200/80 shadow-sm"><CardHeader className="flex flex-col gap-3 border-b border-slate-100 pb-4 md:flex-row md:items-center md:justify-between"><div><CardTitle className="text-lg text-[#0B3558]">Detalhamento das portas</CardTitle><p className="mt-1 text-xs text-slate-500">{selectedCity ? `Cidade selecionada: ${selectedCity}` : "Selecione uma cidade ou veja o ranking geral"} · Dia {selectedDay?.slice(-2) ?? "—"}</p></div><div className="flex flex-wrap items-center gap-2"><select value={selectedDay ?? ""} onChange={event => setSelectedDay(event.target.value)} className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"><option value="">Selecionar dia</option>{data.availableDays.map(day => <option key={day} value={day}>Dia {day.slice(-2)}</option>)}</select>{details.data?.items?.length ? <Button variant="outline" size="sm" onClick={() => exportCsv(details.data.items as unknown as Array<Record<string, unknown>>, `qoe-${data.referenceMonth}-${selectedCity ?? "todas"}.csv`)} className="gap-2"><Download className="h-3.5 w-3.5" /> Exportar CSV</Button> : null}</div></CardHeader><CardContent className="p-0">{details.isLoading ? <div className="flex h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[#0B3558]" /></div> : details.data?.items.length ? <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500"><tr><th className="px-5 py-3">Porta</th><th className="px-3 py-3">Atual</th><th className="px-3 py-3">Anterior</th><th className="px-3 py-3">Dia</th><th className="px-3 py-3">Média 7d</th><th className="px-3 py-3">Semana</th><th className="px-5 py-3 text-right">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{details.data.items.map(item => <tr key={`${item.city}-${item.port}`} className="hover:bg-slate-50"><td className="px-5 py-3.5"><div className="font-bold text-[#0B3558]">{item.port}</div><div className="text-xs text-slate-400">{item.city}</div></td><td className={`px-3 py-3.5 font-bold ${item.currentScore !== null && item.currentScore < 80 ? "text-rose-600" : "text-slate-700"}`}>{score(item.currentScore)}</td><td className="px-3 py-3.5 text-slate-600">{score(item.previousScore)}</td><td className="px-3 py-3.5"><Delta value={item.dailyDelta} /></td><td className="px-3 py-3.5 text-slate-700">{score(item.weeklyAverage)}</td><td className="px-3 py-3.5"><Delta value={item.weeklyDelta} /></td><td className="px-5 py-3.5 text-right"><StatusBadge status={item.status} /></td></tr>)}</tbody></table>{details.data.truncated && <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">Mostrando as 300 maiores prioridades. Selecione uma cidade para ver todas as portas.</p>}</div> : <div className="flex min-h-36 flex-col items-center justify-center gap-2 p-6 text-center text-slate-500"><XCircle className="h-6 w-6 text-slate-300" /><p className="text-sm">Selecione uma cidade ou dia para abrir o detalhamento.</p></div>}</CardContent></Card>

            <p className="flex items-center gap-2 text-xs text-slate-400"><Info className="h-3.5 w-3.5" /> Comparativo semanal = média dos últimos 7 dias contra os 7 dias anteriores. No início do mês, o sistema usa o histórico do mês anterior.</p>
          </main>
        )}
      </div>
    </DashboardLayout>
  );
}

function EmptyState({ onUpload }: { onUpload: () => void }) {
  return <div className="mx-auto mt-16 flex max-w-xl flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm"><div className="rounded-2xl bg-sky-50 p-4 text-[#0B3558]"><FileSpreadsheet className="h-8 w-8" /></div><h2 className="mt-5 text-xl font-extrabold text-[#0B3558]">Ainda não há dados importados</h2><p className="mt-2 text-sm leading-6 text-slate-500">Envie a planilha do mês vigente para começar. O sistema vai guardar o histórico e calcular as quedas diária e semanal.</p><Button onClick={onUpload} className="mt-6 gap-2 bg-[#0B3558] hover:bg-[#164d78]"><Upload className="h-4 w-4" /> Importar primeira planilha</Button></div>;
}
