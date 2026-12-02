"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Card, Col, Input, Row, Select, Space, Statistic, Table, Tag, Typography } from "antd";
import { DownloadOutlined, FilePdfOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { useLocale } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { cyclesApi, employeesApi, plansApi, resultsApi } from "@/lib/api/endpoints";

type RecordRow = Record<string, any>;
type ReportKey = "employees" | "cycles" | "plans" | "results";

function rowsFrom(payload: any): RecordRow[] {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.data?.data)) return payload.data.data;
  return [];
}
function statusText(value: any): string {
  if (value && typeof value === "object") return String(value.label ?? value.key ?? "—");
  return value == null || value === "" ? "—" : String(value);
}
function valueText(value: any): string {
  if (value == null || value === "") return "—";
  if (typeof value === "object") return String(value.name ?? value.full_name ?? value.label ?? value.key ?? "—");
  return String(value);
}
function statusTag(value: any) {
  const key = String(value?.key ?? value ?? "").toLowerCase();
  const color = /approved|complete|finalized|active|published|success/.test(key) ? "success" : /pending|review|progress/.test(key) ? "processing" : /return|reject|fail|inactive|draft/.test(key) ? "warning" : "default";
  return <Tag color={color}>{statusText(value)}</Tag>;
}
function stageTag(value: any) {
  return <Tag color="blue">{valueText(value).replaceAll("_", " ")}</Tag>;
}
function csvCell(value: any) {
  const text = valueText(value).replace(/"/g, '""');
  return `"${text}"`;
}

const samples: Record<ReportKey, RecordRow[]> = {
  employees: [
    { id: "S-001", full_name: "Sample Employee", email: "employee@example.com", department: "Technology", status: "Sample" },
    { id: "S-002", full_name: "Sample Manager", email: "manager@example.com", department: "Human Resources", status: "Sample" },
  ],
  cycles: [
    { id: "S-C01", name: "Annual Performance Cycle", performance_year: 2026, current_stage: "goal_setting", status: "Sample" },
    { id: "S-C02", name: "Mid-Year Check-in", performance_year: 2026, current_stage: "manager_evaluation", status: "Sample" },
  ],
  plans: [
    { id: "S-P01", employee: { full_name: "Sample Employee" }, cycle: { name: "Annual Performance Cycle" }, status: "Sample" },
    { id: "S-P02", employee: { full_name: "Sample Manager" }, cycle: { name: "Annual Performance Cycle" }, status: "Sample" },
  ],
  results: [
    { id: "S-R01", employee: { full_name: "Sample Employee" }, cycle: { name: "Annual Performance Cycle" }, final_rating: "Exceeds Expectations", status: "Sample" },
    { id: "S-R02", employee: { full_name: "Sample Manager" }, cycle: { name: "Annual Performance Cycle" }, final_rating: "Meets Expectations", status: "Sample" },
  ],
};

const reportConfig: Record<ReportKey, { en: string; ar: string; description: string; arDescription: string; columns: { title: string; dataIndex: string; render?: (v: any, row: RecordRow) => any }[] }> = {
  employees: {
    en: "Employees Report", ar: "تقرير الموظفين", description: "Employee directory and organization details.", arDescription: "بيانات الموظفين وتفاصيلهم التنظيمية.",
    columns: [
      { title: "Employee", dataIndex: "full_name", render: (_, r) => <Typography.Text strong>{valueText(r.full_name ?? r.name ?? r.employee?.full_name)}</Typography.Text> },
      { title: "Email", dataIndex: "email", render: (_, r) => <Typography.Text type="secondary">{valueText(r.email ?? r.employee?.email)}</Typography.Text> },
      { title: "Department", dataIndex: "department", render: (_, r) => valueText(r.department?.name ?? r.department ?? r.business_unit?.name) },
      { title: "Job Title", dataIndex: "job_title", render: (_, r) => valueText(r.job_title?.name ?? r.job_title ?? r.position?.name) },
      { title: "Status", dataIndex: "status", render: (v) => statusTag(v) },
    ],
  },
  cycles: {
    en: "Performance Cycles", ar: "دورات الأداء", description: "Cycle status, timeline and current workflow stage.", arDescription: "حالة الدورات والإطار الزمني والمرحلة الحالية.",
    columns: [
      { title: "Cycle", dataIndex: "name", render: (_, r) => valueText(r.name ?? r.title) },
      { title: "Year", dataIndex: "performance_year", render: (_, r) => valueText(r.performance_year ?? r.year) },
      { title: "Start Date", dataIndex: "start_date", render: (v) => valueText(v) },
      { title: "End Date", dataIndex: "end_date", render: (v) => valueText(v) },
      { title: "Stage", dataIndex: "current_stage", render: (v) => stageTag(v) },
      { title: "Status", dataIndex: "status", render: (v) => statusTag(v) },
    ],
  },
  plans: {
    en: "Employee Plans", ar: "خطط الموظفين", description: "Plan ownership, linked cycle and approval status.", arDescription: "الخطط والموظفون والدورة المرتبطة وحالة الاعتماد.",
    columns: [
      { title: "Employee", dataIndex: "employee", render: (_, r) => <Typography.Text strong>{valueText(r.employee?.full_name ?? r.employee?.name ?? r.employee_name)}</Typography.Text> },
      { title: "Cycle", dataIndex: "cycle", render: (_, r) => <Tag color="blue">{valueText(r.cycle?.name ?? r.cycle_name)}</Tag> },
      { title: "Plan ID", dataIndex: "id", render: (v) => valueText(v) },
      { title: "Status", dataIndex: "status", render: (v) => statusTag(v) },
      { title: "Updated", dataIndex: "updated_at", render: (v) => valueText(v) },
    ],
  },
  results: {
    en: "Performance Results", ar: "نتائج الأداء", description: "Published performance outcomes and final ratings.", arDescription: "نتائج الأداء والتقييمات النهائية المنشورة.",
    columns: [
      { title: "Employee", dataIndex: "employee", render: (_, r) => valueText(r.employee?.full_name ?? r.employee?.name ?? r.employee_name) },
      { title: "Cycle", dataIndex: "cycle", render: (_, r) => valueText(r.cycle?.name ?? r.cycle_name) },
      { title: "Final Rating", dataIndex: "final_rating", render: (_, r) => <Tag color="geekblue">{valueText(r.final_rating ?? r.rating?.label ?? r.rating)}</Tag> },
      { title: "Finalized At", dataIndex: "finalized_at", render: (v) => valueText(v) },
      { title: "Status", dataIndex: "status", render: (v) => statusTag(v) },
    ],
  },
};

export function AdminReportsWorkspace() {
  const locale = useLocale();
  const ar = locale === "ar";
  const [report, setReport] = useState<ReportKey>("employees");
  const [search, setSearch] = useState("");
  const [cycleFilter, setCycleFilter] = useState<string | undefined>();

  const employeesQuery = useQuery({ queryKey: ["reports", "employees"], queryFn: () => employeesApi.list({ per_page: 500, sort: "id" }) });
  const cyclesQuery = useQuery({ queryKey: ["reports", "cycles"], queryFn: () => cyclesApi.adminList({ per_page: 500, sort: "id" }) });
  const plansQuery = useQuery({ queryKey: ["reports", "plans"], queryFn: () => plansApi.list({ per_page: 500 }) });
  const resultsQuery = useQuery({ queryKey: ["reports", "results"], queryFn: () => resultsApi.list() });

  const queryByReport = { employees: employeesQuery, cycles: cyclesQuery, plans: plansQuery, results: resultsQuery };
  const currentQuery = queryByReport[report];
  const liveRows = rowsFrom(currentQuery.data);
  const usingSample = !currentQuery.isLoading && liveRows.length === 0;
  const sourceRows = usingSample ? samples[report] : liveRows;
  const config = reportConfig[report];
  const cycleOptions = useMemo(() => {
    const options = rowsFrom(cyclesQuery.data).map((c) => ({ value: String(c.id), label: valueText(c.name ?? c.title) }));
    return options;
  }, [cyclesQuery.data]);

  const filteredRows = useMemo(() => sourceRows.filter((row) => {
    const haystack = JSON.stringify(row).toLowerCase();
    const matchesSearch = haystack.includes(search.toLowerCase());
    const rowCycleId = row.cycle?.id ?? row.cycle_id;
    const matchesCycle = !cycleFilter || String(rowCycleId ?? "") === cycleFilter;
    return matchesSearch && (report === "employees" || report === "cycles" || usingSample || matchesCycle);
  }), [sourceRows, search, cycleFilter, report, usingSample]);

  const columns = config.columns.map((column) => ({
    ...column,
    title: ar ? ({
      Employee: "الموظف", Email: "البريد الإلكتروني", Department: "الإدارة", "Job Title": "المسمى الوظيفي",
      Status: "الحالة", Cycle: "الدورة", Year: "السنة", "Start Date": "تاريخ البداية", "End Date": "تاريخ النهاية",
      Stage: "المرحلة", "Plan ID": "رقم الخطة", Updated: "آخر تحديث", "Final Rating": "التقييم النهائي", "Finalized At": "تاريخ الاعتماد",
    } as Record<string, string>)[column.title] ?? column.title : column.title,
  }));

  const exportCsv = () => {
    const headers = columns.map((c: any) => String(c.title));
    const lines = filteredRows.map((row) => config.columns.map((c) => {
      const raw = c.render ? c.render(row[c.dataIndex], row) : row[c.dataIndex];
      return csvCell(raw);
    }).join(","));
    const csv = "\uFEFF" + [headers.map(csvCell).join(","), ...lines].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `pmp-${report}-report.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const exportPdf = () => window.print();
  const title = ar ? config.ar : config.en;

  return (
    <AppShell role="admin" title={ar ? "التقارير والتحليلات" : "Reports & Analytics"} subtitle={ar ? "تقارير مباشرة من بيانات المنصة الحالية" : "Live reports built from the platform's available data"}>
      <div className="reports-workspace" dir={ar ? "rtl" : "ltr"}>
        <div className="reports-toolbar">
          <Select value={report} onChange={(v) => { setReport(v); setSearch(""); setCycleFilter(undefined); router.replace(`/${locale}/admin/reports?type=${v}`); }} options={(Object.keys(reportConfig) as ReportKey[]).map((key) => ({ value: key, label: ar ? reportConfig[key].ar : reportConfig[key].en }))} style={{ minWidth: 220 }} />
          <Input allowClear prefix={<SearchOutlined />} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={ar ? "ابحث في التقرير..." : "Search report..."} />
          {(report === "plans" || report === "results") && <Select allowClear showSearch optionFilterProp="label" value={cycleFilter} onChange={setCycleFilter} options={cycleOptions} placeholder={ar ? "كل الدورات" : "All cycles"} style={{ minWidth: 190 }} />}
          <Space className="reports-actions">
            <Button icon={<ReloadOutlined />} onClick={() => void currentQuery.refetch()}>{ar ? "تحديث" : "Refresh"}</Button>
            <Button icon={<DownloadOutlined />} type="primary" onClick={exportCsv}>{ar ? "تصدير Excel" : "Export Excel"}</Button>
            <Button icon={<FilePdfOutlined />} onClick={exportPdf}>{ar ? "تصدير PDF" : "Export PDF"}</Button>
          </Space>
        </div>

        {usingSample && <Alert type="warning" showIcon message={ar ? "بيانات تجريبية" : "Sample data"} description={ar ? "لا توجد سجلات من الـ API لهذا التقرير حاليًا. البيانات المعروضة للتجربة فقط وليست بيانات فعلية." : "No records are currently returned by this report's API. The rows below are illustrative only, not real platform data."} />}
        {currentQuery.isError && <Alert type="error" showIcon message={ar ? "تعذر تحميل بيانات التقرير" : "Could not load report data"} description={ar ? "نعرض بيانات تجريبية مؤقتًا. تحقق من اتصال الـ API ثم أعد المحاولة." : "Temporary sample data is shown. Check the API connection and retry."} />}
        <Row gutter={[12, 12]} className="reports-summary">
          <Col xs={12} md={8}><Card><Statistic title={ar ? "عدد السجلات" : "Total records"} value={filteredRows.length} /></Card></Col>
          <Col xs={12} md={8}><Card><Statistic title={ar ? "مصدر البيانات" : "Data source"} value={usingSample ? (ar ? "تجريبي" : "Sample") : (ar ? "API" : "Live API")} styles={{ content: { fontSize: 20, fontWeight: 600 } }} /></Card></Col>
          <Col xs={24} md={8}><Card><Statistic title={ar ? "نوع التقرير" : "Report"} value={title} styles={{ content: { fontSize: 18, fontWeight: 600 } }} /></Card></Col>
        </Row>
        <Card className="reports-table-card" title={<div><Typography.Title level={4} style={{ margin: 0 }}>{title}</Typography.Title><Typography.Text type="secondary">{ar ? config.arDescription : config.description}</Typography.Text></div>} extra={<Tag color={usingSample ? "warning" : "success"}>{usingSample ? (ar ? "بيانات تجريبية" : "Sample data") : (ar ? "بيانات فعلية" : "Live data")}</Tag>}>
          <Table rowKey={(row) => String(row.id ?? row.employee_id ?? row.code ?? row.jisr_id ?? row.email ?? `${row.cycle_id ?? "record"}-${row.plan_id ?? row.result_id ?? row.name ?? JSON.stringify(row)}`)} columns={columns as any} dataSource={filteredRows} loading={currentQuery.isLoading} scroll={{ x: 850 }} pagination={{ pageSize: 10, showSizeChanger: true, hideOnSinglePage: true, showTotal: (total) => ar ? `${total} سجل` : `${total} records` }} locale={{ emptyText: ar ? "لا توجد بيانات" : "No data available" }} />
        </Card>
        <Typography.Text type="secondary" className="reports-footnote">{ar ? "تتحدث التقارير من واجهات البيانات الحالية. قد تختلف الحقول المتاحة حسب ما يرجعه الـ API." : "Reports use the existing API responses. Available fields may vary depending on the backend response."}</Typography.Text>
      </div>
      <style jsx global>{`
        .reports-workspace { display:flex; flex-direction:column; gap:16px; min-width:0; }
        .reports-toolbar { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
        .reports-toolbar > .ant-input-affix-wrapper { flex:1; min-width:180px; max-width:320px; height:42px; }
        .reports-toolbar .ant-select-selector { min-height:42px !important; align-items:center; }
        .reports-actions { margin-inline-start:auto; flex-wrap:wrap; }
        .reports-actions .ant-btn { height:42px; box-shadow:none; }
        .reports-summary .ant-card { height:100%; }
        .reports-table-card .ant-card-head { min-height:72px; }
        .reports-footnote { font-size:12px; }
        @media(max-width:700px) { .reports-toolbar { align-items:stretch; } .reports-toolbar > * { width:100% !important; max-width:none !important; } .reports-actions { margin-inline-start:0; display:flex; } .reports-actions .ant-btn { flex:1; } }
        @media print { body * { visibility:hidden !important; } .reports-table-card, .reports-table-card * { visibility:visible !important; } .reports-table-card { position:absolute !important; inset:0 !important; width:100% !important; border:0 !important; } .reports-table-card .ant-table-pagination, .reports-toolbar, .reports-summary, .reports-footnote, .ant-layout-sider { display:none !important; } }
      `}</style>
    </AppShell>
  );
}
