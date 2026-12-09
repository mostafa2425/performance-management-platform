"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { App, Alert, Button, Card, Collapse, Col, Form, Input, InputNumber, Modal, Popconfirm, Row, Select, Space, Skeleton, Tag, Typography } from "antd";
import { ArrowLeftOutlined, CheckCircleFilled, ClockCircleOutlined, MessageOutlined, PlusOutlined, UserOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { AppShell } from "@/components/layout/app-shell";
import { ApiRequestError } from "@/lib/api/client";
import { authApi, cyclesApi, employeesApi, metaApi, plansApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/api/query-hooks";
import type { KpiUnitsMeta, WordingSuggestionResponse } from "@/lib/api/types";
import { PlanContentEditor } from "./plan-content-editor";
import { PlanReadonlyTree } from "./plans/plan-readonly-tree";
import { PlanActionModal } from "./plans/plan-action-modal";
import { PlanHistoryPanel } from "./plans/plan-history-panel";
import { PlanSnapshotsPanel } from "./plans/plan-snapshots-panel";

import { commentsForTarget, formatInstant, planStatusTag, resolveActionLabel, returnSourceLabel, workflowActions, type PlanMode } from "./plans/plan-shared";


type ItemEditorAiToolsProps = {
  form: ReturnType<typeof Form.useForm>[0];
  type: "objective" | "kpi";
  planId: number;
  objectiveText?: { en?: string; ar?: string };
  objectiveCategoryId?: number;
  ar: boolean;
};

function ItemEditorAiTools({ form, type, planId, objectiveText, objectiveCategoryId, ar }: ItemEditorAiToolsProps) {
  const { message } = App.useApp();
  const t = (en: string, arabic: string) => ar ? arabic : en;
  const objectiveValue = Form.useWatch("text", form) as { en?: string; ar?: string } | undefined;
  const kpiValue = Form.useWatch("name", form) as { en?: string; ar?: string } | undefined;
  const measurementType = Form.useWatch("measurement_type", form);
  const direction = Form.useWatch("direction", form);
  const target = Form.useWatch("target", form);
  const categoryId = Form.useWatch("category_id", form);
  const [loading, setLoading] = useState(false);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [suggestion, setSuggestion] = useState<WordingSuggestionResponse | null>(null);
  const [suggestionOpen, setSuggestionOpen] = useState(false);
  const [analysis, setAnalysis] = useState<{ status?: string; score?: number | null } | null>(null);
  const currentText = type === "objective" ? objectiveValue : kpiValue;
  const requestSuggestion = async () => {
    const value = currentText;
    if (!value?.en?.trim() || !value?.ar?.trim()) return;
    setLoading(true);
    try {
      const result = await plansApi.wordingSuggestions(planId, type === "objective"
        ? { type: "objective", text: { en: value.en, ar: value.ar }, category_id: Number(categoryId ?? objectiveCategoryId) }
        : { type: "kpi", text: { en: value.en, ar: value.ar }, objective_text: { en: objectiveText?.en || "", ar: objectiveText?.ar || "" }, kpi: { measurement_type: measurementType, direction, target: target == null ? null : Number(target) } });
      setSuggestion(result);
      setSuggestionOpen(true);
    } catch (error) {
      const apiError = error as ApiRequestError;
      message.error(apiError.status === 429
        ? t("Too many requests. Try again in " + (apiError.retryAfterSeconds || 60) + " seconds.", "طلبات كثيرة. حاول مرة أخرى بعد " + (apiError.retryAfterSeconds || 60) + " ثانية.")
        : error instanceof Error ? error.message : t("Could not suggest wording.", "تعذر اقتراح صياغة."));
    } finally {
      setLoading(false);
    }
  };
  const runAnalysis = async () => {
    if (type !== "kpi" || !kpiValue?.en?.trim() || !measurementType || !direction || target == null || !objectiveText?.en?.trim() || !objectiveText?.ar?.trim()) return;
    setAnalysisLoading(true);
    try {
      const result = await plansApi.smartAnalysis(planId, {
        kpi: { name: { en: kpiValue.en, ar: kpiValue.ar || "" }, measurement_type: measurementType, direction, target: Number(target) },
        objective: { text: { en: objectiveText.en, ar: objectiveText.ar }, category_id: Number(objectiveCategoryId) },
      });
      setAnalysis(result);
      if (result.cached) message.info(t("This content was already analysed.", "تم تحليل هذا المحتوى من قبل."));
    } catch (error) {
      const apiError = error as ApiRequestError;
      message.error(apiError.status === 429
        ? t("Too many requests. Try again in " + (apiError.retryAfterSeconds || 60) + " seconds.", "طلبات كثيرة. حاول مرة أخرى بعد " + (apiError.retryAfterSeconds || 60) + " ثانية.")
        : error instanceof Error ? error.message : t("Could not run SMART Analysis.", "تعذر تشغيل تحليل SMART."));
    } finally {
      setAnalysisLoading(false);
    }
  };
  const acceptSuggestion = () => {
    if (!suggestion?.suggestion) return;
    form.setFieldValue(type === "objective" ? "text" : "name", suggestion.suggestion);
    setSuggestionOpen(false);
  };
  const disabled = loading || !currentText?.en?.trim() || !currentText?.ar?.trim();
  return (
    <Space wrap style={{ marginBottom: 12 }}>
      {type === "objective" ? (
        <Button loading={loading} disabled={disabled || (!categoryId && !objectiveCategoryId)} onClick={requestSuggestion}>
          {t("Improve objective wording", "تحسين صياغة الهدف")}
        </Button>
      ) : (
        <>
          <Button type="primary" loading={analysisLoading} disabled={analysisLoading || !kpiValue?.en?.trim() || !measurementType || !direction || target == null || !objectiveText?.en?.trim() || !objectiveText?.ar?.trim()} onClick={runAnalysis}>
            {t("SMART Analysis", "تحليل SMART")}
          </Button>
          <Button loading={loading} disabled={disabled || !objectiveText?.en?.trim() || !objectiveText?.ar?.trim()} onClick={requestSuggestion}>
            {t("Improve wording", "تحسين الصياغة")}
          </Button>
          {analysis ? <Tag color={analysis.status === "passed" ? "success" : analysis.status === "below_threshold" ? "warning" : "default"}>
            {(analysis.score != null ? String(analysis.score) + "/100 · " : "") + (analysis.status || t("Analysed", "تم التحليل"))}
          </Tag> : null}
        </>
      )}
      <Modal open={suggestionOpen} title={t("Wording suggestion", "اقتراح تحسين الصياغة")} width={760} styles={{ body: { paddingTop: 12, paddingBottom: 8 } }} onCancel={() => setSuggestionOpen(false)} footer={suggestion?.needs_improvement ? [
        <Button key="keep" onClick={() => setSuggestionOpen(false)}>{t("Keep Original", "الاحتفاظ بالأصل")}</Button>,
        <Button key="accept" type="primary" onClick={acceptSuggestion}>{t("Accept Suggestion", "قبول الاقتراح")}</Button>,
      ] : <Button onClick={() => setSuggestionOpen(false)}>{t("Close", "إغلاق")}</Button>}>
        {suggestion?.needs_improvement && suggestion.suggestion ? <Row gutter={[12, 12]}>
          <Col xs={24} md={12}>
            <Card size="small" title={t("Original", "النص الأصلي")} styles={{ body: { padding: 12 } }}>
              <Space orientation="vertical" size={8} style={{ width: "100%" }}>
                <Typography.Paragraph dir="ltr" style={{ margin: 0 }}>{currentText?.en}</Typography.Paragraph>
                <Typography.Paragraph dir="rtl" style={{ margin: 0 }}>{currentText?.ar}</Typography.Paragraph>
              </Space>
            </Card>
          </Col>
          <Col xs={24} md={12}>
            <Card size="small" title={t("Suggested", "الصياغة المقترحة")} styles={{ body: { padding: 12 } }}>
              <Space orientation="vertical" size={8} style={{ width: "100%" }}>
                <Typography.Paragraph dir="ltr" style={{ margin: 0 }}>{suggestion.suggestion.en}</Typography.Paragraph>
                <Typography.Paragraph dir="rtl" style={{ margin: 0 }}>{suggestion.suggestion.ar}</Typography.Paragraph>
              </Space>
            </Card>
          </Col>
        </Row> : <Alert type="success" showIcon title={t("The wording is already clear", "الصياغة واضحة بالفعل")} />}
      </Modal>
    </Space>
  );
}

function toDraftObjectives(objectives: any[] = []) {
  return objectives.map((objective) => ({
    id: objective.id,
    category_id: objective.category_id,
    text: objective.text && typeof objective.text === "object"
      ? { en: objective.text.en || "", ar: objective.text.ar || "" }
      : { en: objective.text || "", ar: objective.text || "" },
    kpis: (objective.kpis || []).map((kpi: any) => ({
      id: kpi.id,
      name: kpi.name && typeof kpi.name === "object"
        ? { en: kpi.name.en || "", ar: kpi.name.ar || "" }
        : { en: kpi.name || "", ar: kpi.name || "" },
      measurement_type: kpi.measurement_type || "number_amount",
      unit: kpi.unit || "count",
      direction: kpi.direction === "lower" ? "lower" : "higher",
      target: kpi.target == null ? null : Number(kpi.target),
      baseline: kpi.baseline == null || kpi.baseline === "" ? null : Number(kpi.baseline),
      weight_pct: Math.round((kpi.weight_bp || 0) / 100),
      smart: kpi.smart,
    })),
  }));
}

function toApiObjectives(objectives: any[]) {
  return objectives.map((objective) => ({
    ...(objective.id ? { id: objective.id } : {}),
    category_id: objective.category_id,
    text: objective.text,
    kpis: (objective.kpis || []).map((kpi: any) => ({
      ...(kpi.id ? { id: kpi.id } : {}),
      name: kpi.name,
      measurement_type: kpi.measurement_type,
      unit: kpi.unit,
      direction: kpi.direction,
      target: kpi.target,
      baseline: kpi.baseline ?? null,
      weight_bp: Math.round((kpi.weight_pct || 0) * 100),
    })),
  }));
}

function WorkflowActions({ plan, ar, onAction }: { plan: any; ar: boolean; onAction: (action: string) => void }) {
  const actions = workflowActions(plan?.allowed_actions || []);
  const t = (en: string, arabic: string) => ar ? arabic : en;
  if (!actions.length) return null;
  return (
    <Space wrap>
      {actions.map((action: string) => (
        <Button
          key={action}
          type={["submit", "approve", "employee_approve"].includes(action) ? "primary" : "default"}
          className={["approve", "employee_approve"].includes(action) ? "pmp-approve-button" : undefined}
          icon={["approve", "employee_approve"].includes(action) ? <CheckCircleFilled /> : undefined}
          danger={["return", "delete", "request_modification"].includes(action)}
          onClick={() => onAction(action)}
        >
          {resolveActionLabel(action, ar, plan)}
        </Button>
      ))}
    </Space>
  );
}

function PlanDetailLoadingSkeleton({ mode }: { mode: PlanMode }) {
  const infoCards = (count: number) => (
    <Row gutter={[10, 10]}>
      {Array.from({ length: count }, (_, index) => (
        <Col xs={12} sm={8} md={6} key={index}>
          <Card className="plan-detail-info-card" size="small" style={{ height: "100%", borderRadius: 10 }}>
            <Skeleton active title={false} paragraph={{ rows: 2, width: ["42%", "76%"] }} />
          </Card>
        </Col>
      ))}
    </Row>
  );

  return (
    <div className="plan-detail-workspace plan-detail-loading" style={{ width: "100%" }}>
      <Space orientation="vertical" size={16} style={{ width: "100%" }}>
        <div className="plan-detail-page-toolbar">
          <div className="plan-detail-page-heading">
            <Skeleton.Button active shape="default" size="large" />
            <div style={{ flex: 1, minWidth: 220 }}>
              <Skeleton active title={{ width: 180 }} paragraph={{ rows: 1, width: "68%" }} />
            </div>
          </div>
          <Space wrap>
            <Skeleton.Button active />
            <Skeleton.Button active />
          </Space>
        </div>

        <Card className="plan-detail-hero-card" styles={{ body: { padding: 16 } }}>
          <Space orientation="vertical" size={18} style={{ width: "100%" }}>
            <Skeleton active title={{ width: 220 }} paragraph={false} />
            <div>
              <Skeleton active title={{ width: 150 }} paragraph={false} />
              {infoCards(mode === "employee" ? 4 : 8)}
            </div>
            <div>
              <Skeleton active title={{ width: 130 }} paragraph={false} />
              {infoCards(3)}
            </div>
          </Space>
        </Card>

        <Card className="plan-detail-section plan-detail-objectives" title={<Skeleton.Input active size="small" />}>
          <Row gutter={[12, 12]}>
            {[0, 1, 2].map((item) => (
              <Col xs={12} md={8} key={item}>
                <Card className="plan-summary-card" size="small">
                  <Skeleton active title={{ width: "48%" }} paragraph={{ rows: 1, width: "30%" }} />
                </Card>
              </Col>
            ))}
          </Row>
          <div style={{ marginTop: 18 }}>
            <Skeleton active title={false} paragraph={{ rows: 1, width: "58%" }} />
            {[0, 1].map((item) => (
              <Card key={item} size="small" style={{ marginTop: 10 }}>
                <Skeleton active title={{ width: "52%" }} paragraph={{ rows: 1, width: "34%" }} />
                <Row gutter={[12, 12]}>
                  {[0, 1].map((kpi) => (
                    <Col xs={24} md={12} key={kpi}>
                      <Card size="small"><Skeleton active title={{ width: "46%" }} paragraph={{ rows: 2 }} /></Card>
                    </Col>
                  ))}
                </Row>
              </Card>
            ))}
          </div>
        </Card>

        {mode !== "employee" ? (
          <div className="plan-detail-workflow-grid">
            <Card className="plan-detail-section plan-detail-history" title={<Skeleton.Input active size="small" />}>
              <Space orientation="vertical" size={20} style={{ width: "100%" }}>
                {[0, 1, 2, 3].map((item) => (
                  <Space key={item} align="start" size={12}>
                    <Skeleton.Avatar active size={30} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Skeleton active title={{ width: "58%" }} paragraph={{ rows: 2, width: ["36%", "78%"] }} />
                    </div>
                  </Space>
                ))}
              </Space>
            </Card>
          </div>
        ) : null}

        {mode !== "employee" ? (
          <Card className="plan-detail-section plan-detail-snapshots" title={<Skeleton.Input active size="small" />}>
            {[0, 1].map((item) => (
              <Card key={item} size="small" style={{ marginBottom: 10 }}>
                <Skeleton active title={{ width: "48%" }} paragraph={false} />
              </Card>
            ))}
          </Card>
        ) : null}
      </Space>
    </div>
  );
}

export function ApiPlanDetailWorkspace({ mode }: { mode: PlanMode }) {
  const params = useParams<{ planId: string }>();
  const planId = Number(params.planId);
  const router = useRouter();
  const locale = useLocale();
  const ar = locale === "ar";
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [itemEditor, setItemEditor] = useState<{ type: "objective" | "kpi" | "newKpi"; objectiveIndex: number; kpiIndex?: number } | null>(null);
  const [itemForm] = Form.useForm();
  const [addObjectiveRequest, setAddObjectiveRequest] = useState(0);
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string[]>>({});
  const [smartBlockers, setSmartBlockers] = useState<Array<{ kpi_id: number; objective_id: number; reason: "below_threshold" | "unscored"; score: number | null; threshold: number }>>([]);
  const [pendingAction, setPendingAction] = useState("");
  const [actionDialog, setActionDialog] = useState(false);
  const t = (en: string, arabic: string) => ar ? arabic : en;
  const listPath = `/${locale}/${mode === "admin" ? "admin/plan-reviews" : mode === "manager" ? "manager/objectives" : "employee/objectives"}`;

  const planQuery = useQuery({
    queryKey: [...queryKeys.plans, "detail", planId],
    queryFn: () => plansApi.get(planId),
    enabled: Number.isFinite(planId) && planId > 0,
  });

  // Admin content editing is allowed only before the first admin approval.
  const adminApprovalHistory = useQuery({
    queryKey: ["plans", planId, "history"],
    queryFn: () => plansApi.history(planId),
    enabled: mode === "admin" && Number.isFinite(planId) && planId > 0,
  });
  const planData = planQuery.data;
  const plan = (planData ?? {}) as any;
  const cycles = useQuery({ queryKey: queryKeys.cycles, queryFn: cyclesApi.mine });
  const employeeProfileQuery = useQuery({
    queryKey: ["plan-employee-profile", mode, plan?.employee?.id],
    queryFn: () => mode === "employee" ? authApi.me() : employeesApi.get(plan.employee.id),
    enabled: Boolean(plan?.employee?.id),
  });
  const employeeProfile = mode === "employee"
    ? employeeProfileQuery.data?.employee
    : employeeProfileQuery.data;
  const categories = useQuery({ queryKey: ["meta", "objective-categories"], queryFn: metaApi.objectiveCategories });
  const units = useQuery({ queryKey: ["meta", "kpi-units"], queryFn: metaApi.kpiUnits });
  const planCycleId = plan.cycle_id;
  const cycle = useMemo(
    () => (cycles.data || []).find((item: { id?: number }) => item.id === planCycleId),
    [cycles.data, planCycleId],
  );
  const canEdit = Boolean(plan?.allowed_actions?.includes("edit_content"));
  const planStatusKey = String(plan?.status?.key ?? plan?.status ?? "").toLowerCase();
  const isDraft = planStatusKey === "draft";
  const hasAdminApproval = ((adminApprovalHistory.data || []) as any[]).some(
    (event) => event.action === "plan_approved_by_admin",
  );
  const isAlreadyApproved = hasAdminApproval ||
    ["approved", "pending_employee", "complete"].includes(planStatusKey);
  const canEditContent = mode === "admin"
    ? adminApprovalHistory.isSuccess && !isAlreadyApproved
    : canEdit;

  const refresh = async (id?: number) => {
    await qc.invalidateQueries({ queryKey: queryKeys.plans });
    await qc.invalidateQueries({ queryKey: [ "cycles" ] });
    if (id) {
      await qc.invalidateQueries({ queryKey: [...queryKeys.plans, "detail", id] });
      await qc.invalidateQueries({ queryKey: ["plans", id, "history"] });
    }
  };

  const save = useMutation({
    mutationFn: (objectives: any[]) => plansApi.saveContent(planId, {
      version: plan.version,
      objectives: toApiObjectives(objectives),
    }),
    onSuccess: async (updated: any) => {
      message.success(t("Plan content saved", "تم حفظ محتوى الخطة"));
      setEditing(false);
      setServerFieldErrors({});
      setItemEditor(null);
      await refresh(updated?.id || planId);
    },
    onError: (error: Error) => {
      const apiError = error as ApiRequestError;
      const fields = apiError.fields || {};
      setServerFieldErrors(fields);
      if (itemEditor) {
        const itemErrors = Object.entries(fields).flatMap(([fieldPath, errors]) => {
          const parts = fieldPath.split(".");
          const objectiveIndex = Number(parts[1]);
          if (!Number.isInteger(objectiveIndex) || objectiveIndex !== itemEditor.objectiveIndex) return [];
          if (itemEditor.type === "objective" && parts[2] === "text" && (parts[3] === "en" || parts[3] === "ar")) {
            return [{ name: ["text", parts[3]], errors }];
          }
          if (itemEditor.type === "kpi" && parts[2] === "kpis" && Number(parts[3]) === itemEditor.kpiIndex && parts[4] === "name" && (parts[5] === "en" || parts[5] === "ar")) {
            return [{ name: ["name", parts[5]], errors }];
          }
          return [];
        });
        if (itemErrors.length) itemForm.setFields(itemErrors);
      }
      const fieldError = Object.values(fields)[0]?.[0];
      message.error(fieldError || apiError.message);
    },
  });

  const openItemEditor = (type: "objective" | "kpi", objectiveIndex: number, kpiIndex?: number) => {
    const objective = (plan.objectives || [])[objectiveIndex];
    if (!objective) return;
    const kpi = kpiIndex === undefined ? null : (objective.kpis || [])[kpiIndex];
    itemForm.resetFields();
    setItemEditor({ type, objectiveIndex, ...(kpiIndex === undefined ? {} : { kpiIndex }) });
  };

  const openAddKpiEditor = (objectiveIndex: number) => {
    itemForm.resetFields();
    setItemEditor({ type: "newKpi", objectiveIndex });
  };

  useEffect(() => {
    if (!itemEditor) return;
    const objective = (plan.objectives || [])[itemEditor.objectiveIndex];
    if (!objective) return;
    if (itemEditor.type === "objective") {
      itemForm.setFieldsValue({
        text: objective.text && typeof objective.text === "object"
          ? objective.text
          : { en: objective.text || "", ar: objective.text || "" },
        category_id: objective.category_id ?? undefined,
      });
      return;
    }
    if (itemEditor.type === "newKpi") {
      const measurementType = (units.data as KpiUnitsMeta | undefined)?.measurement_types?.find((item) => item.value === "number_amount");
      const usedWeight = (objective.kpis || []).reduce((sum: number, kpi: any) => sum + Number(kpi.weight_bp || 0) / 100, 0);
      itemForm.setFieldsValue({
        name: { en: "", ar: "" },
        measurement_type: "number_amount",
        unit: measurementType?.units?.[0]?.value || "count",
        direction: "higher",
        target: null,
        weight_pct: Math.max(0, Math.floor(100 - usedWeight)),
      });
      return;
    }
    const kpi = objective.kpis?.[itemEditor.kpiIndex ?? -1];
    if (!kpi) return;
    itemForm.setFieldsValue({
      name: kpi.name && typeof kpi.name === "object"
        ? kpi.name
        : { en: kpi.name || "", ar: kpi.name || "" },
      measurement_type: kpi.measurement_type || "number_amount",
      unit: kpi.unit || "count",
      direction: kpi.direction === "lower" ? "lower" : "higher",
      target: kpi.target == null ? null : Number(kpi.target),
      weight_pct: Math.round(Number(kpi.weight_bp || 0) / 100),
    });
  }, [itemEditor, plan.objectives, itemForm, units.data]);

  const saveItemEditor = async () => {
    if (!itemEditor) return;
    try {
      const values = await itemForm.validateFields();
      const objectives = toDraftObjectives(plan.objectives || []);
      const objective = objectives[itemEditor.objectiveIndex];
      if (itemEditor.type === "objective") {
        objective.text = values.text;
        objective.category_id = values.category_id ?? null;
      } else if (itemEditor.type === "newKpi") {
        objective.kpis.push({
          ...values,
          target: values.target ?? null,
          baseline: null,
          weight_pct: Number(values.weight_pct),
        });
      } else if (itemEditor.kpiIndex !== undefined) {
        objective.kpis[itemEditor.kpiIndex] = {
          ...objective.kpis[itemEditor.kpiIndex],
          ...values,
          target: values.target ?? null,
          baseline: values.baseline ?? null,
          weight_pct: Number(values.weight_pct),
        };
      }
      save.mutate(objectives);
    } catch {
      // Ant Design Form displays field validation errors inline.
    }
  };

  const deletePlanItem = (type: "objective" | "kpi", objectiveIndex: number, kpiIndex?: number) => {
    const objectives = toDraftObjectives(plan.objectives || []);
    if (type === "objective") {
      objectives.splice(objectiveIndex, 1);
    } else if (kpiIndex !== undefined) {
      objectives[objectiveIndex]?.kpis.splice(kpiIndex, 1);
    }
    save.mutate(objectives);
  };

  const deleteItemEditor = () => {
    if (!itemEditor || itemEditor.type === "newKpi") return;
    deletePlanItem(itemEditor.type, itemEditor.objectiveIndex, itemEditor.kpiIndex);
  };

  const transition = useMutation({
    mutationFn: ({ action, payload }: { action: string; payload: any }) => {
      if (["submit", "submit_plan"].includes(action)) {
        const objectives = plan.objectives || [];
        const totalObjectiveWeightBp = objectives.reduce(
          (sum: number, objective: any) => sum + (objective.kpis || []).reduce(
            (objectiveSum: number, kpi: any) => objectiveSum + Number(kpi.weight_bp || 0),
            0,
          ),
          0,
        );
        if (!objectives.length || Math.abs(totalObjectiveWeightBp - 10000) > 0) {
          throw new Error(t(
            `The total weight of all objectives must equal 100% before submission. Current total: ${(totalObjectiveWeightBp / 100).toFixed(2)}%.`,
            `يجب أن يساوي مجموع أوزان جميع الأهداف 100% قبل الإرسال. الإجمالي الحالي: ${(totalObjectiveWeightBp / 100).toFixed(2)}%.`,
          ));
        }
      }
      return plansApi.transition(planId, action, { version: plan.version, ...payload });
    },
    onSuccess: async (updated: any) => {
      setSmartBlockers([]);
      message.success(t("Workflow action completed", "تم تنفيذ الإجراء بنجاح"));
      setActionDialog(false);
      setPendingAction("");
      await refresh(updated?.id || planId);
    },
    onError: (error: Error) => {
      const apiError = error as ApiRequestError;
      const details = apiError.details as { rule?: string; threshold?: number; kpis?: Array<{ kpi_id: number; objective_id: number; reason: "below_threshold" | "unscored"; score: number | null }> } | undefined;
      if (apiError.status === 422 && apiError.code === "domain_rule_violated" && details?.rule === "smart_score_below_threshold") {
        const threshold = Number(details.threshold);
        setSmartBlockers((details.kpis || []).map((item) => ({ ...item, threshold })));
        window.setTimeout(() => document.getElementById(`plan-kpi-${details.kpis?.[0]?.kpi_id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
        message.error(t("Some KPIs need SMART Analysis before this action can be completed.", "بعض مؤشرات الأداء تحتاج إلى تحليل SMART قبل إتمام هذا الإجراء."));
        return;
      }
      message.error(error.message);
    },
  });

  const removePlan = useMutation({
    mutationFn: () => plansApi.remove(planId),
    onSuccess: async () => {
      message.success(t("Draft deleted", "تم حذف المسودة"));
      await refresh(planId);
      router.push(listPath);
    },
    onError: (error: Error) => message.error(error.message),
  });

  const historyVisible = mode !== "employee";
  const employeeName = plan?.employee?.name || plan?.employee?.full_name || "—";
  const pageTitle = t("Plan details", "تفاصيل الخطة");
  const cycleLabel = cycle
    ? String(typeof cycle.name === "object" ? (ar ? cycle.name.ar : cycle.name.en) : cycle.name) + " · " + cycle.performance_year
    : "#" + String(plan.cycle_id);
  const employeeInfo: Array<[string, React.ReactNode]> = [
    ...(mode !== "employee" ? [
      [t("Employee", "الموظف"), employeeProfile?.full_name || employeeName] as [string, React.ReactNode],
      [t("Employee code", "كود الموظف"), employeeProfile?.code || plan.employee?.code || "—"] as [string, React.ReactNode],
      [t("Email", "البريد الإلكتروني"), employeeProfile?.email || "—"] as [string, React.ReactNode],
      [t("Business unit", "قطاع الأعمال"), employeeProfile?.business_unit?.name || "—"] as [string, React.ReactNode],
    ] : []),
    ...(mode === "employee" && plan?.current_manager?.name ? [[t("Manager", "المدير"), plan.current_manager.name] as [string, React.ReactNode]] : []),
    [t("Department", "الإدارة"), employeeProfile?.department?.name || "—"],
    [t("Job title", "المسمى الوظيفي"), employeeProfile?.job_title?.name || "—"],
    [t("Location", "الموقع"), employeeProfile?.location?.name || "—"],
  ];
  const planInfo: Array<[string, React.ReactNode]> = [
    [t("Performance cycle", "دورة الأداء"), cycleLabel],
    [t("Created at", "تاريخ الإنشاء"), formatInstant(plan.created_at, ar)],
    [t("Last updated", "آخر تحديث"), formatInstant(plan.updated_at, ar)],
  ];
  const workflowPlan = {
    ...plan,
    allowed_actions: (plan.allowed_actions || []).filter((action: string) => {
      const isSubmitAction = action === "submit" || action === "submit_plan";
      const hasNoObjectives = (plan.objectives || []).length === 0;

      return !(editing && isSubmitAction) &&
        !(mode === "manager" && isSubmitAction && hasNoObjectives);
    }),
  };
  const renderInfoCards = (items: Array<[string, React.ReactNode]>) => (
    <Row gutter={[10, 10]}>
      {items.map(([label, value]) => (
        <Col xs={12} sm={8} md={6} lg={6} key={label}>
          <Card className="plan-detail-info-card" size="small" style={{ height: "100%", borderRadius: 10 }} styles={{ body: { padding: "12px 14px" } }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>{label}</Typography.Text>
            <div style={{ fontWeight: 600, marginTop: 5, lineHeight: 1.45, overflowWrap: "anywhere" }}>{value || "—"}</div>
          </Card>
        </Col>
      ))}
    </Row>
  );

  if (!Number.isFinite(planId) || planId <= 0) {
    return (
      <>
        <Form form={itemForm} style={{ display: "none" }} />
        <AppShell role={mode} title={pageTitle}>
          <Alert type="error" title={t("Invalid plan ID", "رقم الخطة غير صحيح")} />
        </AppShell>
      </>
    );
  }
  if (planQuery.isLoading) {
    return (
      <>
        <Form form={itemForm} style={{ display: "none" }} />
        <AppShell role={mode} title={pageTitle}>
          <PlanDetailLoadingSkeleton mode={mode} />
        </AppShell>
      </>
    );
  }
  if (planQuery.isError || !planData) {
    return (
      <>
        <Form form={itemForm} style={{ display: "none" }} />
        <AppShell role={mode} title={pageTitle}>
          <Alert type="error" showIcon title={(planQuery.error as Error)?.message || t("Plan not found", "لم يتم العثور على الخطة")} action={<Button onClick={() => router.push(listPath)}>{t("Back to plans", "العودة للخطط")}</Button>} />
        </AppShell>
      </>
    );
  }

  return (
    <AppShell
      role={mode}
    >
      <div className={`plan-detail-workspace${mode === "employee" ? " employee-plan-detail" : ""}`} style={{ width: "100%", maxWidth: "100%", marginInline: "auto" }}>
      <Space orientation="vertical" size={16} style={{ width: "100%" }}>
        <div className="plan-detail-page-toolbar">
          <div className="plan-detail-page-heading">
            <Button
              type="text"
              className="plan-detail-back-button"
              icon={<ArrowLeftOutlined />}
              aria-label={t("Back to objectives", "العودة إلى الأهداف")}
              title={t("Back to objectives", "العودة إلى الأهداف")}
              onClick={() => router.push(listPath)}
            />
            <div>
              <Typography.Title level={3} style={{ margin: 0 }}>{pageTitle}</Typography.Title>
              <Typography.Text type="secondary">
                {t("Review employee information, objectives, KPIs and workflow.", "راجع بيانات الموظف والأهداف ومؤشرات الأداء وسير العمل.")}
              </Typography.Text>
            </div>
          </div>
          <div className="plan-detail-page-actions">
            <Space wrap>
              {mode === "manager" && editing && canEditContent ? (
                <Button onClick={() => setEditing(false)}>{t("Cancel", "إلغاء")}</Button>
              ) : null}
              <WorkflowActions plan={workflowPlan} ar={ar} onAction={(action) => { setPendingAction(action); setActionDialog(true); }} />
            </Space>
          </div>
        </div>

        {(plan.return_source || plan.open_comments?.return_source) ? (
          <Alert
            className="plan-return-notice"
            type="warning"
            showIcon
            title={
              <Space wrap size={8}>
                <Typography.Text strong>{returnSourceLabel(plan.return_source || plan.open_comments?.return_source, ar)}</Typography.Text>
                <Tag color="warning">{t("Action required", "يتطلب إجراء")}</Tag>
              </Space>
            }
            description={
              <div className="plan-return-notice-meta">
                <span><UserOutlined /> {plan.open_comments?.actor?.name || "—"}</span>
                <span><ClockCircleOutlined /> {formatInstant(plan.open_comments?.created_at, ar)}</span>
              </div>
            }
          />
        ) : null}

        {typeof plan.reopen_reason === "string" && plan.reopen_reason.trim() ? (
          <Alert
            type="info"
            showIcon
            title={t("Reopen reason", "سبب إعادة فتح الخطة")}
            description={plan.reopen_reason}
          />
        ) : null}

        {commentsForTarget(plan.open_comments || null, "plan").length ? (
          <Card
            className="plan-detail-section plan-level-comments"
            title={
              <Space size={8}>
                <MessageOutlined />
                <Typography.Text strong>{t("Plan-level comments", "تعليقات على الخطة")}</Typography.Text>
                <Tag>{commentsForTarget(plan.open_comments || null, "plan").length}</Tag>
              </Space>
            }
          >
            <Space orientation="vertical" size={10} style={{ width: "100%" }}>
              {commentsForTarget(plan.open_comments || null, "plan").map((comment: any, index: number) => (
                <div className="plan-level-comment" key={comment.id || index}>
                  <MessageOutlined />
                  <Typography.Paragraph style={{ margin: 0, whiteSpace: "pre-wrap" }}>
                    {comment.body}
                  </Typography.Paragraph>
                </div>
              ))}
            </Space>
          </Card>
        ) : null}

        <Card
          className="plan-detail-hero-card"
          title={
            <Space wrap size={10}>
              <Typography.Title level={4} style={{ margin: 0 }}>{employeeName}</Typography.Title>
              {mode !== "employee" && plan.employee?.code ? <Tag>#{plan.employee.code}</Tag> : null}
              {planStatusTag(plan.status, ar)}
              {plan.requires_admin_attention ? <Tag color="orange">{t("Needs attention", "تحتاج إلى متابعة")}</Tag> : null}
            </Space>
          }
          extra={<Typography.Text type="secondary">{t("Plan", "الخطة")} #{plan.id}</Typography.Text>}
          styles={{ body: { padding: 16 } }}
        >
          <Space orientation="vertical" size={18} style={{ width: "100%" }}>
            <div>
              <Typography.Text strong style={{ display: "block", marginBottom: 10 }}>
                {t("Employee information", "بيانات الموظف")}
              </Typography.Text>
              {renderInfoCards(employeeInfo)}
            </div>
            <div>
              <Typography.Text strong style={{ display: "block", marginBottom: 10 }}>
                {t("Plan information", "بيانات الخطة")}
              </Typography.Text>
              {renderInfoCards(planInfo)}
            </div>
          </Space>
        </Card>

        {mode === "employee" && plan.content_visible === false ? (
          <div style={{ maxWidth: 720, width: "100%" }}>
          <Alert type="info" showIcon title={t("Waiting for Manager Submission", "في انتظار إرسال المدير للخطة")}
            description={t("Your manager has not submitted your objectives for review yet. You cannot comment or approve until the plan is submitted.", "لم يرسل مديرك الأهداف للمراجعة بعد. لن تتمكن من التعليق أو الاعتماد قبل إرسال الخطة.")}
          />
          </div>
        ) : null}

        {((mode === "manager" && canEdit) || (mode === "admin" && canEditContent)) && !editing ? (
          categories.isLoading || units.isLoading ? <Skeleton active /> : categories.isError || units.isError ? (
            <Alert type="error" showIcon title={t("Could not load objective categories or KPI units.", "تعذر تحميل تصنيفات الأهداف أو وحدات المؤشرات.")} />
          ) : (
            <div style={{ display: "none" }}>
              <PlanContentEditor
                initialObjectives={toDraftObjectives(plan.objectives || [])}
                categories={(categories.data || []) as any}
                units={(units.data || {}) as KpiUnitsMeta}
                ar={ar}
                modalOnly
                planId={planId}
                canUseObjectiveBank={mode === "manager" && canEdit}
                addObjectiveRequest={addObjectiveRequest}
                loading={save.isPending}
                saveAsDraft={mode === "manager"}
                canAnalyzeSmart={mode !== "employee" && (mode === "manager" ? canEdit : canEditContent)}
                canOverrideSmart={mode === "admin" && ["draft", "returned", "pending_admin"].includes(planStatusKey)}
                onSave={(objectives) => save.mutate(objectives)}
              />
            </div>
          )
        ) : null}

        {mode === "admin" && adminApprovalHistory.isError ? (
          <Alert
            type="warning"
            showIcon
            title={t("Editing is unavailable", "التعديل غير متاح")}
            description={t(
              "The approval history could not be verified, so editing is disabled to protect an already approved plan.",
              "تعذر التحقق من سجل الاعتماد، لذلك تم إيقاف التعديل لحماية أي خطة سبق اعتمادها.",
            )}
          />
        ) : null}

        {smartBlockers.length ? (
          <Alert
            type="warning"
            showIcon
            title={t("SMART Analysis is required for some KPIs", "بعض مؤشرات الأداء تحتاج إلى تحليل SMART")}
            description={t("Review the highlighted KPIs below, run SMART Analysis, then try the workflow action again.", "راجع مؤشرات الأداء المحددة أدناه، وشغّل تحليل SMART، ثم أعد تنفيذ الإجراء.")}
          />
        ) : null}

        <Collapse
          className="plan-detail-objectives-collapse"
          style={{ width: "100%" }}
          defaultActiveKey={["objectives"]}
          items={[
            {
              key: "objectives",
              label: <Typography.Text strong>{t("Objectives & KPIs", "الأهداف ومؤشرات الأداء")}</Typography.Text>,
              extra: (
                <Space wrap onClick={(event) => event.stopPropagation()}>
                  {(mode === "manager" && canEdit) || (mode === "admin" && canEditContent) ? (
                    <>
                      <Button type="primary" ghost icon={<PlusOutlined />} onClick={() => setAddObjectiveRequest((value) => value + 1)}>
                        {t("Add objective", "إضافة هدف")}
                      </Button>
                      {mode === "manager" && isDraft ? (
                        <Button type="primary" loading={save.isPending} onClick={() => save.mutate(toDraftObjectives(plan.objectives || []))}>
                          {t("Save draft", "حفظ المسودة")}
                        </Button>
                      ) : null}
                    </>
                  ) : null}

                </Space>
              ),
              children: (
                <div className="plan-detail-section plan-detail-objectives">
                  {editing && canEditContent ? (
                    categories.isLoading || units.isLoading ? <Skeleton active /> : categories.isError || units.isError ? (
                      <Alert type="error" showIcon title={t("Could not load objective categories or KPI units.", "تعذر تحميل تصنيفات الأهداف أو وحدات المؤشرات.")} />
                    ) : (
                      <PlanContentEditor
                        initialObjectives={toDraftObjectives(plan.objectives || [])}
                        categories={(categories.data || []) as any}
                        units={(units.data || {}) as KpiUnitsMeta}
                        ar={ar}
                        loading={save.isPending}
                        addObjectiveRequest={addObjectiveRequest}
                        openComments={plan.open_comments}
                        planId={planId}
                        canUseObjectiveBank={mode === "manager" && canEdit}
                        serverFieldErrors={serverFieldErrors}
                        canAnalyzeSmart={mode !== "employee" && (mode === "manager" ? canEdit : canEditContent)}
                        canOverrideSmart={mode === "admin" && ["draft", "returned", "pending_admin"].includes(planStatusKey)}
                        onSave={(objectives) => save.mutate(objectives)}
                      />
                    )
                  ) : (
                    <PlanReadonlyTree
                      ar={ar}
                      planId={planId}
                      units={units.data as KpiUnitsMeta | undefined}
                      objectives={plan.objectives}
                      openComments={plan.open_comments}
                      contentVisible={plan.content_visible !== false}
                      showRatingScale={mode === "manager" || mode === "employee"}
                      showSmart
                      smartBlockers={smartBlockers}
                      showCategory={mode !== "employee"}
                      canEdit={canEditContent}
                      onEditObjective={(index) => openItemEditor("objective", index)}
                      onEditKpi={(objectiveIndex, kpiIndex) => openItemEditor("kpi", objectiveIndex, kpiIndex)}
                      onDeleteObjective={(objectiveIndex) => deletePlanItem("objective", objectiveIndex)}
                      onDeleteKpi={(objectiveIndex, kpiIndex) => deletePlanItem("kpi", objectiveIndex, kpiIndex)}
                      onAddKpi={openAddKpiEditor}
                    />
                  )}
                </div>
              ),
            },
          ]}
        />

        {historyVisible ? (
          <>
            <Collapse
              className="plan-detail-history-collapse"
              style={{ width: "100%" }}
              defaultActiveKey={[]}
              items={[
                {
                  key: "workflow-history",
                  label: <Typography.Text strong>{t("Workflow history", "سجل سير العمل")}</Typography.Text>,
                  extra: planStatusTag(plan.status, ar),
                  children: (
                    <div className="plan-detail-section plan-detail-history" style={{ width: "100%" }}>
                      <PlanHistoryPanel planId={plan.id} ar={ar} />
                    </div>
                  ),
                },
              ]}
            />
            <Collapse
              className="plan-detail-snapshots-collapse"
              style={{ width: "100%" }}
              defaultActiveKey={[]}
              items={[
                {
                  key: "plan-snapshots",
                  label: <Typography.Text strong>{t("Plan snapshots", "نسخ الخطة المحفوظة")}</Typography.Text>,
                  children: (
                    <div className="plan-detail-section plan-detail-snapshots" style={{ width: "100%" }}>
                      <PlanSnapshotsPanel planId={plan.id} ar={ar} />
                    </div>
                  ),
                },
              ]}
            />
          </>
        ) : null}

        <Modal
          open={Boolean(itemEditor)}
          title={itemEditor?.type === "objective" ? t("Edit objective", "تعديل الهدف") : itemEditor?.type === "newKpi" ? t("Add KPI", "إضافة مؤشر أداء") : t("Edit KPI", "تعديل مؤشر الأداء")}
          width={760}
          style={{ maxWidth: "calc(100vw - 32px)" }}
          okText={t("Save Changes", "حفظ التعديلات")}
          cancelText={t("Cancel", "إلغاء")}
          confirmLoading={save.isPending}
          onOk={saveItemEditor}
          onCancel={() => setItemEditor(null)}
          forceRender
          footer={(_, { OkBtn, CancelBtn }) => (
            <Space style={{ width: "100%", justifyContent: "space-between" }}>
              {itemEditor?.type !== "newKpi" ? <Popconfirm
                title={t("Delete this item?", "هل تريد حذف هذا العنصر؟")}
                description={itemEditor?.type === "objective" ? t("This will also delete all KPIs under this objective.", "سيؤدي ذلك إلى حذف جميع المؤشرات المرتبطة بهذا الهدف.") : t("This KPI will be permanently removed from the plan.", "سيتم حذف مؤشر الأداء من الخطة نهائياً.")}
                okText={t("Delete", "حذف")}
                cancelText={t("Cancel", "إلغاء")}
                okButtonProps={{ danger: true, loading: save.isPending }}
                onConfirm={deleteItemEditor}
              >
                <Button danger disabled={save.isPending}>{t("Delete", "حذف")}</Button>
              </Popconfirm> : <span />}
              <Space><CancelBtn /><OkBtn /></Space>
            </Space>
          )}
        >
          <Form form={itemForm} layout="vertical">
            {itemEditor?.type === "objective" ? (
              <>
                <Form.Item name={["text", "en"]} label={t("Objective text (English)", "نص الهدف (بالإنجليزية)")} rules={[{ required: true, whitespace: true, max: 2000 }]}>
                  <Input dir="ltr" maxLength={2000} showCount />
                </Form.Item>
                <Form.Item name={["text", "ar"]} label={t("Objective text (Arabic)", "نص الهدف (بالعربية)")} rules={[{ required: true, whitespace: true, max: 2000 }]}>
                  <Input dir="rtl" maxLength={2000} showCount />
                </Form.Item>
                {categories.isSuccess ? (
                  <Form.Item name="category_id" label={t("Category", "التصنيف")}>
                    <Select allowClear options={(categories.data || []).map((item: any) => ({ value: item.id, label: typeof item.name === "object" ? (ar ? item.name.ar : item.name.en) : item.name }))} />
                  </Form.Item>
                ) : null}
                {planId && canEditContent ? <ItemEditorAiTools form={itemForm} type="objective" planId={planId} ar={ar} /> : null}
              </>
            ) : (
              <>
                <Form.Item name={["name", "en"]} label={t("KPI name (English)", "اسم المؤشر (بالإنجليزية)")} rules={[{ required: true, whitespace: true, max: 1000 }]}>
                  <Input dir="ltr" maxLength={1000} showCount />
                </Form.Item>
                <Form.Item name={["name", "ar"]} label={t("KPI name (Arabic)", "اسم المؤشر (بالعربية)")} rules={[{ required: true, whitespace: true, max: 1000 }]}>
                  <Input dir="rtl" maxLength={1000} showCount />
                </Form.Item>
                <Row gutter={12}>
                  <Col span={12}>
                    <Form.Item name="measurement_type" label={t("Measurement type", "نوع القياس")} rules={[{ required: true }]}>
                      <Select
                        placeholder={t("Select measurement type", "اختر نوع القياس")}
                        options={((units.data as KpiUnitsMeta | undefined)?.measurement_types || []).map((item) => ({
                          value: item.value,
                          label: typeof item.label === "object" ? (ar ? item.label.ar : item.label.en) : item.label,
                        }))}
                        onChange={(value) => {
                          const firstUnit = (units.data as KpiUnitsMeta | undefined)?.measurement_types.find((item) => item.value === value)?.units?.[0]?.value;
                          itemForm.setFieldValue("unit", firstUnit);
                        }}
                      />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item noStyle shouldUpdate={(previous, current) => previous.measurement_type !== current.measurement_type}>
                      {() => {
                        const selectedType = itemForm.getFieldValue("measurement_type");
                        const unitOptions = (units.data as KpiUnitsMeta | undefined)?.measurement_types.find((item) => item.value === selectedType)?.units || [];
                        return (
                          <Form.Item name="unit" label={t("Unit", "الوحدة")} rules={[{ required: true }]}>
                            <Select
                              placeholder={t("Select unit", "اختر الوحدة")}
                              options={unitOptions.map((item) => ({
                                value: item.value,
                                label: typeof item.label === "object" ? (ar ? item.label.ar : item.label.en) : item.label,
                              }))}
                            />
                          </Form.Item>
                        );
                      }}
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item name="direction" label={t("Direction", "اتجاه الاحتساب")} rules={[{ required: true }]}>
                      <Select options={((units.data as KpiUnitsMeta | undefined)?.directions || ["higher", "lower"]).map((direction) => ({ value: direction, label: direction === "higher" ? t("Higher is better", "الأعلى أفضل") : t("Lower is better", "الأقل أفضل") }))} />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      name="target"
                      label={t("Target", "المستهدف")}
                      rules={[
                        { required: true },
                        { validator: async (_, value) => {
                          const maxTarget = Number((units.data as KpiUnitsMeta | undefined)?.max_percentage_target ?? 1000);
                          if (itemForm.getFieldValue("measurement_type") === "percentage" && value != null && Number(value) > maxTarget) {
                            throw new Error(t(`Percentage target cannot exceed ${maxTarget}.`, `لا يمكن أن يتجاوز مستهدف النسبة المئوية ${maxTarget}.`));
                          }
                        } },
                      ]}
                    >
                      <InputNumber
                        min={0}
                        max={itemForm.getFieldValue("measurement_type") === "percentage" ? Number((units.data as KpiUnitsMeta | undefined)?.max_percentage_target ?? 1000) : undefined}
                        style={{ width: "100%" }}
                      />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      name="weight_pct"
                      label={t("Weight (%)", "الوزن (%)")}
                      rules={[
                        { required: true, message: t("Weight is required", "الوزن مطلوب") },
                        {
                          validator: async (_, value) => {
                            if (value === undefined || value === null || value === "") return;
                            const objective = (plan.objectives || [])[itemEditor?.objectiveIndex ?? -1];
                            const otherWeight = (objective?.kpis || []).reduce(
                              (sum: number, kpi: any, index: number) =>
                                index === itemEditor?.kpiIndex ? sum : sum + Number(kpi.weight_bp || 0) / 100,
                              0,
                            );
                            const remaining = Math.max(0, 100 - otherWeight);
                            if (Number(value) > remaining) {
                              throw new Error(t(
                                `Total KPI weight for this objective cannot exceed 100%. Maximum available is ${remaining}%.`,
                                `لا يمكن أن يتجاوز مجموع أوزان مؤشرات هذا الهدف 100%. الحد الأقصى المتاح هو ${remaining}%.`,
                              ));
                            }
                          },
                        },
                      ]}
                    >
                      <InputNumber min={0} max={100} precision={0} style={{ width: "100%" }} />
                    </Form.Item>
                  </Col>
                </Row>
                {planId && canEditContent ? <ItemEditorAiTools form={itemForm} type="kpi" planId={planId} objectiveText={(plan.objectives || [])[itemEditor?.objectiveIndex ?? -1]?.text} objectiveCategoryId={(plan.objectives || [])[itemEditor?.objectiveIndex ?? -1]?.category_id} ar={ar} /> : null}
              </>
            )}
          </Form>
        </Modal>

        <PlanActionModal
          open={actionDialog}
          action={pendingAction}
          ar={ar}
          plan={plan}
          loading={transition.isPending || removePlan.isPending}
          onCancel={() => { setActionDialog(false); setPendingAction(""); }}
          onConfirm={(payload) => {
            if (pendingAction === "delete") {
              removePlan.mutate();
              setActionDialog(false);
              return;
            }
            transition.mutate({ action: pendingAction, payload });
          }}
        />
      </Space>
      </div>
    </AppShell>
  );
}
