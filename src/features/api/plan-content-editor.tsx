"use client";

import { Alert, App, Button, Card, Checkbox, Col, Collapse, Drawer, Empty, Form, Input, InputNumber, Modal, Popconfirm, Progress, Row, Select, Skeleton, Space, Tag, theme, Typography } from "antd";
import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { CaretRightOutlined, DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import type { KpiUnitsMeta, ObjectiveBankEntry, ObjectiveCategory, KpiSmartResult, WordingSuggestionResponse } from "@/lib/api/types";
import { ApiRequestError } from "@/lib/api/client";
import { plansApi } from "@/lib/api/endpoints";
import { commentsForTarget, type OpenComments } from "./plans/plan-shared";

type ObjectiveDraft = {
  id?: number;
  category_id?: number;
  category_inactive?: boolean;
  text: { en: string; ar: string };
  kpis: Array<{
    id?: number;
    name: { en: string; ar: string };
    measurement_type: string;
    unit: string;
    direction: "higher" | "lower";
    target: number | null;
    baseline?: number | null;
    weight_pct?: number;
    smart?: KpiSmartResult;
  }>;
};

type BulkWordingItem = {
  key: string;
  label: string;
  target: "objective" | "kpi";
  index?: number;
  original: { en: string; ar: string };
  suggestion?: { en: string; ar: string };
  needsImprovement: boolean;
  error?: string;
};

type Props = {
  initialObjectives: ObjectiveDraft[];
  categories: ObjectiveCategory[];
  units: KpiUnitsMeta | Record<string, never>;
  ar: boolean;
  loading?: boolean;
  openComments?: OpenComments;
  onSave: (objectives: ObjectiveDraft[]) => void;
  addObjectiveRequest?: number;
  modalOnly?: boolean;
  planId?: number;
  canUseObjectiveBank?: boolean;
  serverFieldErrors?: Record<string, string[]>;
  saveAsDraft?: boolean;
  canAnalyzeSmart?: boolean;
  canOverrideSmart?: boolean;
};

function InlineComments({
  openComments,
  target,
  id,
  ar,
}: {
  openComments?: OpenComments;
  target: "plan" | "objective" | "kpi";
  id?: number | null;
  ar: boolean;
}) {
  const comments = commentsForTarget(openComments || null, target, id);
  if (!comments.length) return null;
  return (
    <Space orientation="vertical" size={6} style={{ width: "100%", marginBottom: 12 }}>
      {comments.map((comment, index) => (
        <Alert
          key={`${target}-${id}-${index}`}
          type="warning"
          showIcon
          title={ar ? "ملاحظة تحتاج معالجة" : "Comment to address"}
          description={comment.body}
        />
      ))}
    </Space>
  );
}

function bilingual(value: { ar?: string; en?: string } | string | undefined, ar: boolean) {
  if (!value) return "";
  if (typeof value === "string") return value;
  return ar ? value.ar || value.en || "" : value.en || value.ar || "";
}

function KpiFields({
  objectiveIndex,
  kpiField,
  measurementTypes,
  directions,
  maxPercentageTarget,
  ar,
  t,
  canRemove,
  onRemove,
  openComments,
  planId,
  canAnalyzeSmart,
  canOverrideSmart,
}: {
  objectiveIndex: number;
  kpiField: { key: number; name: number };
  measurementTypes: KpiUnitsMeta["measurement_types"];
  directions: KpiUnitsMeta["directions"];
  maxPercentageTarget: number;
  ar: boolean;
  t: (en: string, arabic: string) => string;
  canRemove: boolean;
  onRemove: () => void;
  openComments?: OpenComments;
  planId?: number;
  canAnalyzeSmart: boolean;
  canOverrideSmart: boolean;
}) {
  const form = Form.useFormInstance();
  const { message } = App.useApp();
  const measurementType = Form.useWatch(["objectives", objectiveIndex, "kpis", kpiField.name, "measurement_type"], form);
  const kpiId = Form.useWatch(["objectives", objectiveIndex, "kpis", kpiField.name, "id"], form);
  const kpiName = Form.useWatch(["objectives", objectiveIndex, "kpis", kpiField.name, "name"], form);
  const kpiWeight = Form.useWatch(["objectives", objectiveIndex, "kpis", kpiField.name, "weight_pct"], form);
  const objectiveText = Form.useWatch(["objectives", objectiveIndex, "text"], form);
  const objectiveCategoryId = Form.useWatch(["objectives", objectiveIndex, "category_id"], form);
  const kpiType = Form.useWatch(["objectives", objectiveIndex, "kpis", kpiField.name, "measurement_type"], form);
  const kpiDirection = Form.useWatch(["objectives", objectiveIndex, "kpis", kpiField.name, "direction"], form);
  const kpiTarget = Form.useWatch(["objectives", objectiveIndex, "kpis", kpiField.name, "target"], form);
  const smart = Form.useWatch(["objectives", objectiveIndex, "kpis", kpiField.name, "smart"], form) as KpiSmartResult | undefined;
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisCached, setAnalysisCached] = useState(false);
  const [wordingLoading, setWordingLoading] = useState(false);
  const [wordingOpen, setWordingOpen] = useState(false);
  const [wording, setWording] = useState<WordingSuggestionResponse | null>(null);
  const [wordingLanguage, setWordingLanguage] = useState<"en" | "ar">("en");
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [overrideLoading, setOverrideLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [smartError, setSmartError] = useState("");
  useEffect(() => { setAnalysisCached(false); }, [kpiName?.en, objectiveText?.en, kpiType, kpiDirection, kpiTarget, objectiveCategoryId]);
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);
  const updateSmart = (value: KpiSmartResult) => {
    form.setFieldValue(["objectives", objectiveIndex, "kpis", kpiField.name, "smart"], value);
  };
  const runSmartAnalysis = async () => {
    if (!planId || !canAnalyzeSmart || analysisLoading || cooldown > 0) return;
    setAnalysisLoading(true);
    setSmartError("");
    try {
      const result = await plansApi.smartAnalysis(planId, {
        kpi: { name: { en: kpiName?.en || "", ar: kpiName?.ar || "" }, measurement_type: kpiType, direction: kpiDirection, target: kpiTarget == null ? null : Number(kpiTarget) },
        objective: { text: { en: objectiveText?.en || "", ar: objectiveText?.ar || "" }, category_id: Number(objectiveCategoryId) },
      });
      updateSmart({ ...result, arabic_changed_since_scoring: smart?.arabic_changed_since_scoring ?? false });
      setAnalysisCached(result.cached);
      if (result.cached) setSmartError(t("This English content was already analysed. Change the English wording or measurement to run a new analysis.", "تم تحليل هذا المحتوى الإنجليزي من قبل. غيّر الصياغة الإنجليزية أو نوع القياس لإجراء تحليل جديد."));
    } catch (error) {
      const apiError = error as ApiRequestError;
      if (apiError.status === 429) {
        const seconds = apiError.retryAfterSeconds || 60;
        setCooldown(seconds);
        setSmartError(t(`Too many requests. Try again in ${seconds} seconds.`, `طلبات كثيرة. حاول مرة أخرى بعد ${seconds} ثانية.`));
      } else if (apiError.status === 503 || apiError.code === "ai_unavailable") {
        setSmartError(t("SMART Analysis is temporarily unavailable. Try again later or ask an Admin to override.", "تحليل SMART غير متاح مؤقتًا. حاول لاحقًا أو اطلب من المسؤول تجاوز التقييم."));
      } else if (apiError.status === 502 || apiError.code === "ai_invalid_response") {
        setSmartError(t("The analysis failed. Please try again.", "فشل التحليل. يرجى المحاولة مرة أخرى."));
      } else {
        setSmartError(error instanceof Error ? error.message : t("Could not analyse this KPI.", "تعذر تحليل مؤشر الأداء."));
      }
    } finally {
      setAnalysisLoading(false);
    }
  };
  const requestWording = async (language: "en" | "ar") => {
    setWordingLanguage(language);
    const latestKpiName = form.getFieldValue(["objectives", objectiveIndex, "kpis", kpiField.name, "name"]);
    const latestObjectiveText = form.getFieldValue(["objectives", objectiveIndex, "text"]);
    const latestTarget = form.getFieldValue(["objectives", objectiveIndex, "kpis", kpiField.name, "target"]);
    if (!planId || !latestKpiName?.en?.trim() || !latestKpiName?.ar?.trim() || !latestObjectiveText?.en?.trim() || !latestObjectiveText?.ar?.trim() || latestTarget == null) { message.warning("Complete both language fields and the KPI target first."); return; }
    setWordingLoading(true);
    setSmartError("");
    try {
      const result = await plansApi.wordingSuggestions(planId, {
        type: "kpi",
        text: { en: latestKpiName.en, ar: latestKpiName.ar },
        objective_text: { en: latestObjectiveText.en, ar: latestObjectiveText.ar },
        kpi: { measurement_type: kpiType, direction: kpiDirection, target: Number(latestTarget) },
      });
      setWording(result);
      setWordingOpen(true);
    } catch (error) {
      const apiError = error as ApiRequestError;
      if (apiError.status === 429) {
        const seconds = apiError.retryAfterSeconds || 60;
        setCooldown(seconds);
        setSmartError(t(`Too many requests. Try again in ${seconds} seconds.`, `طلبات كثيرة. حاول مرة أخرى بعد ${seconds} ثانية.`));
      } else if (apiError.status === 503 || apiError.code === "ai_unavailable") {
        setSmartError(t("Wording suggestions are temporarily unavailable.", "اقتراحات الصياغة غير متاحة مؤقتًا."));
      } else {
        setSmartError(error instanceof Error ? error.message : t("Could not suggest wording.", "تعذر اقتراح صياغة."));
      }
    } finally {
      setWordingLoading(false);
    }
  };
  const acceptWording = () => {
    if (!wording?.suggestion) return;
    const englishChanged = wordingLanguage === "en" && wording.suggestion.en !== (kpiName?.en || "");
    const arabicChanged = wordingLanguage === "ar" && wording.suggestion.ar !== (kpiName?.ar || "");
    form.setFieldValue(["objectives", objectiveIndex, "kpis", kpiField.name, "name", wordingLanguage], wording.suggestion[wordingLanguage]);
    if (englishChanged) {
      form.setFieldValue(["objectives", objectiveIndex, "kpis", kpiField.name, "smart"], undefined);
      setAnalysisCached(false);
    } else if (arabicChanged && smart) {
      updateSmart({ ...smart, arabic_changed_since_scoring: true });
    }
    setWordingOpen(false);
  };
  const applyOverride = async () => {
    if (!planId || !kpiId || !overrideReason.trim()) return;
    setOverrideLoading(true);
    setSmartError("");
    try {
      const result = await plansApi.smartOverride(planId, kpiId, overrideReason.trim());
      updateSmart(result);
      setOverrideOpen(false);
      setOverrideReason("");
    } catch (error) {
      const apiError = error as ApiRequestError;
      setSmartError(apiError.code === "stage_closed" || apiError.code === "plan_status_not_overridable"
        ? t("This plan stage no longer allows a SMART override.", "مرحلة الخطة الحالية لا تسمح بتجاوز تقييم SMART.")
        : error instanceof Error ? error.message : t("Could not apply the override.", "تعذر تطبيق التجاوز."));
    } finally {
      setOverrideLoading(false);
    }
  };

  return (
    <Card
      size="small"
      type="inner"
      title={
        <Space wrap size={8}>
          <Typography.Text strong>{bilingual(kpiName, ar) || t("New KPI", "مؤشر جديد")}</Typography.Text>
          <Tag color="blue">{t("Weight", "الوزن")}: {Number(kpiWeight || 0).toLocaleString(ar ? "ar-EG" : "en-US", { maximumFractionDigits: 0 })}%</Tag>
        </Space>
      }
      extra={canRemove ? (
        <Popconfirm
          title={t("Delete KPI?", "حذف مؤشر الأداء؟")}
          description={t("This KPI will be removed from this objective.", "سيتم حذف مؤشر الأداء من هذا الهدف.")}
          okText={t("Delete", "حذف")}
          cancelText={t("Keep", "إلغاء")}
          okButtonProps={{ danger: true }}
          onConfirm={onRemove}
        >
          <Button danger type="text" size="small" icon={<DeleteOutlined />}>
            {t("Delete", "حذف")}
          </Button>
        </Popconfirm>
      ) : null}
    >
      <InlineComments openComments={openComments} target="kpi" id={kpiId} ar={ar} />
      <Modal open={wordingOpen} title={t("Wording suggestion", "اقتراح تحسين الصياغة")} width={760} styles={{ body: { paddingTop: 12, paddingBottom: 8 } }} onCancel={() => setWordingOpen(false)} footer={wording?.needs_improvement ? [
        <Button key="keep" onClick={() => setWordingOpen(false)}>{t("Keep Original", "الاحتفاظ بالأصل")}</Button>,
        <Button key="accept" type="primary" onClick={acceptWording}>{t("Accept Suggestion", "قبول الاقتراح")}</Button>,
      ] : <Button onClick={() => setWordingOpen(false)}>{t("Close", "إغلاق")}</Button>}>
        {wording?.needs_improvement && wording.suggestion ? <Row gutter={[12, 12]}>
          <Col xs={24} md={12}>
            <Card size="small" title={t("Original", "النص الأصلي")} styles={{ body: { padding: 12 } }}>
              <Space orientation="vertical" size={8} style={{ width: "100%" }}>
                <Typography.Paragraph dir="ltr" style={{ margin: 0 }}>{wordingLanguage === "en" ? kpiName?.en || "" : kpiName?.ar || ""}</Typography.Paragraph>
              </Space>
            </Card>
          </Col>
          <Col xs={24} md={12}>
            <Card size="small" title={t("Suggested", "الصياغة المقترحة")} styles={{ body: { padding: 12 } }}>
              <Space orientation="vertical" size={8} style={{ width: "100%" }}>
                <Typography.Paragraph dir="ltr" style={{ margin: 0 }}>{wording.suggestion[wordingLanguage]}</Typography.Paragraph>
              </Space>
            </Card>
          </Col>
        </Row> : <Alert type="success" showIcon title={t("The wording is already clear", "الصياغة واضحة بالفعل")} />}
      </Modal>
      <Modal open={overrideOpen} title={t("Admin SMART override", "تجاوز المسؤول لتقييم SMART")} confirmLoading={overrideLoading} okText={t("Apply override", "تطبيق التجاوز")} cancelText={t("Cancel", "إلغاء")} onCancel={() => setOverrideOpen(false)} onOk={applyOverride} okButtonProps={{ disabled: !overrideReason.trim() || overrideReason.length > 1000 }}>
        <Typography.Paragraph>{t("Provide a reason for approving this KPI without a passing AI score.", "اكتب سبب اعتماد مؤشر الأداء دون اجتياز تقييم الذكاء الاصطناعي.")}</Typography.Paragraph>
        <Input.TextArea rows={4} maxLength={1000} showCount value={overrideReason} onChange={(event) => setOverrideReason(event.target.value)} />
      </Modal>
      <Form.Item name={[kpiField.name, "id"]} hidden>
        <Input />
      </Form.Item>
      <Form.Item label={t("KPI name (English)", "اسم المؤشر (بالإنجليزية)")} name={[kpiField.name, "name", "en"]} rules={[{ required: true, whitespace: true, max: 1000 }]}>
        <Input dir="ltr" placeholder="Enter KPI name in English" suffix={canAnalyzeSmart ? <Button className="plan-wording-improve-button" type="primary" size="small" loading={wordingLoading} disabled={wordingLoading || cooldown > 0} onClick={() => requestWording("en")}>{t("Improve", "تحسين")}</Button> : null} />
      </Form.Item>
      <Form.Item label={t("KPI name (Arabic)", "اسم المؤشر (بالعربية)")} name={[kpiField.name, "name", "ar"]} rules={[{ required: true, whitespace: true, max: 1000 }]}>
        <Input dir="rtl" placeholder="أدخل اسم المؤشر بالعربية" suffix={canAnalyzeSmart ? <Button className="plan-wording-improve-button" type="primary" size="small" loading={wordingLoading} disabled={wordingLoading || cooldown > 0} onClick={() => requestWording("ar")}>{t("Improve", "تحسين")}</Button> : null} />
      </Form.Item>
      <Row gutter={[16, 0]}>
        <Col xs={24} md={12}>
          <Form.Item name={[kpiField.name, "measurement_type"]} label={t("Type", "النوع")} rules={[{ required: true }]}>
            <Select
              placeholder={t("Select measurement type", "اختر نوع القياس")}
              options={measurementTypes.map((item) => ({
                value: item.value,
                label: bilingual(item.label, ar),
              }))}
              onChange={(value) => {
                const firstUnit = measurementTypes.find((item) => item.value === value)?.units?.[0]?.value;
                form.setFieldValue(["objectives", objectiveIndex, "kpis", kpiField.name, "unit"], firstUnit);
              }}
            />
          </Form.Item>
        </Col>
        <Form.Item name={[kpiField.name, "unit"]} hidden><Input /></Form.Item>
        <Col xs={24} md={12}>
          <Form.Item name={[kpiField.name, "direction"]} label={t("Direction", "الاتجاه")} rules={[{ required: true }]}>
            <Select
              placeholder={t("Select direction", "اختر الاتجاه")}
              options={directions.map((direction) => ({
                value: direction,
                label: direction === "higher" ? t("Higher is better", "الأعلى أفضل") : t("Lower is better", "الأقل أفضل"),
              }))}
            />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            name={[kpiField.name, "target"]}
            label={t("Target", "المستهدف")}
            rules={[
              { required: true },
              { validator: async (_, value) => {
                if (measurementType === "percentage" && value != null && Number(value) > maxPercentageTarget) {
                  throw new Error(t(`Percentage target cannot exceed ${maxPercentageTarget}.`, `لا يمكن أن يتجاوز مستهدف النسبة المئوية ${maxPercentageTarget}.`));
                }
              } },
            ]}
          >
            <InputNumber min={0} max={measurementType === "percentage" ? maxPercentageTarget : undefined} placeholder={t("Enter target", "أدخل المستهدف")} style={{ width: "100%" }} />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item name={[kpiField.name, "weight_pct"]} label={t("Weight %", "الوزن %")} rules={[{ required: true }]}>
            <InputNumber min={0} max={100} step={1} precision={0} placeholder={t("Enter whole number", "أدخل رقمًا صحيحًا")} style={{ width: "100%" }} />
          </Form.Item>
        </Col>
      </Row>
      {canAnalyzeSmart ? (
        <Space wrap style={{ marginBottom: 12 }}>
          <Button size="middle" type="primary" loading={analysisLoading} disabled={analysisLoading || cooldown > 0 || analysisCached || !kpiName?.en?.trim() || !kpiType || !kpiDirection || kpiTarget == null} onClick={runSmartAnalysis}>
            {t("SMART Analysis", "تحليل SMART")}{cooldown > 0 ? ` (${cooldown}s)` : ""}
          </Button>
        </Space>
      ) : null}
      {planId ? (
        <Card size="small" style={{ marginBottom: 16, borderColor: "#cbd8ea" }} styles={{ body: { padding: 12 } }}>
          <Space orientation="vertical" size={10} style={{ width: "100%" }}>
            <Space wrap align="center">
              <Typography.Text strong>SMART</Typography.Text>
              {smart?.status === "passed" ? <Tag color="success">{smart.kind === "override" ? t("Passed by Admin override", "تم الاجتياز بتجاوز المسؤول") : t("SMART passed", "اجتاز تقييم SMART")}</Tag>
                : smart?.status === "below_threshold" ? <Tag color="warning">{t("Below threshold", "أقل من الحد المطلوب")}</Tag>
                : <Tag color="default">{t("Needs SMART Analysis", "يحتاج إلى تحليل SMART")}</Tag>}
              {smart?.score != null ? <Typography.Text strong>{smart.score} / 100</Typography.Text> : null}
              {smart?.threshold != null ? <Typography.Text type="secondary">{t("Required", "المطلوب")}: {smart.threshold}</Typography.Text> : null}
            </Space>
            {smart?.kind === "override" && smart.override_reason ? <Typography.Text type="secondary">{t("Admin reason", "سبب تجاوز المسؤول")}: {smart.override_reason}</Typography.Text> : null}
            {smart?.arabic_changed_since_scoring ? <Alert type="info" showIcon title={t("Arabic wording changed since scoring. The SMART score is based on English content.", "تم تعديل الصياغة العربية بعد التقييم. تعتمد نتيجة SMART على المحتوى الإنجليزي.")} /> : null}
            {smart?.criteria?.length ? (
              <Collapse size="small" items={[{ key: "criteria", label: t("View SMART criteria feedback", "عرض ملاحظات معايير SMART"), children: (
                <Space orientation="vertical" size={8} style={{ width: "100%" }}>
                  {smart.criteria.map((criterion) => <div key={criterion.key}>
                    <Space wrap><Typography.Text strong>{criterion.key.replace("_", " ")}</Typography.Text><Tag>{criterion.score}/20</Tag></Space>
                    <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>{ar ? criterion.feedback.ar : criterion.feedback.en}</Typography.Paragraph>
                  </div>)}
                  {smart.improvement_areas ? <Alert type="warning" title={t("Improvement areas", "مجالات التحسين")} description={ar ? smart.improvement_areas.ar : smart.improvement_areas.en} /> : null}
                </Space>
              )}]} />
            ) : null}
            {canOverrideSmart && kpiId ? <Button size="middle" onClick={() => setOverrideOpen(true)}>{t("Admin override", "تجاوز المسؤول")}</Button> : null}
            {smartError ? <Alert type="warning" showIcon title={smartError} /> : null}
          </Space>
        </Card>
      ) : null}
    </Card>
  );
}

function ObjectiveWordingTools({ objectiveIndex, planId, ar, language, t }: { objectiveIndex: number; planId?: number; ar: boolean; language: "en" | "ar"; t: (en: string, arabic: string) => string }) {
  const form = Form.useFormInstance();
  const { message } = App.useApp();
  const textValue = Form.useWatch(["objectives", objectiveIndex, "text"], form);
  const categoryId = Form.useWatch(["objectives", objectiveIndex, "category_id"], form);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<WordingSuggestionResponse | null>(null);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => { if (cooldown <= 0) return; const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000); return () => window.clearInterval(timer); }, [cooldown]);
  const requestSuggestion = async () => {
    const latestText = form.getFieldValue(["objectives", objectiveIndex, "text"]); const latestCategoryId = form.getFieldValue(["objectives", objectiveIndex, "category_id"]); if (!planId || !latestText?.en?.trim() || !latestText?.ar?.trim() || !latestCategoryId || cooldown > 0) { message.warning("Complete both objective language fields and select a category first."); return; }
    setLoading(true);
    setError("");
    try {
      const suggestion = await plansApi.wordingSuggestions(planId, {
        type: "objective",
        text: { en: latestText.en, ar: latestText.ar },
        category_id: Number(latestCategoryId),
      });
      setResult(suggestion);
      setOpen(true);
    } catch (requestError) {
      const apiError = requestError as ApiRequestError;
      if (apiError.status === 429) setCooldown(apiError.retryAfterSeconds || 60);
      setError(apiError.status === 429
        ? t(`Too many requests. Try again in ${apiError.retryAfterSeconds || 60} seconds.`, `طلبات كثيرة. حاول مرة أخرى بعد ${apiError.retryAfterSeconds || 60} ثانية.`)
        : requestError instanceof Error ? requestError.message : t("Could not suggest objective wording.", "تعذر اقتراح صياغة الهدف."));
    } finally {
      setLoading(false);
    }
  };
  return (
    <>
      <Button className="plan-wording-improve-button" type="primary" size="small" loading={loading} disabled={loading || cooldown > 0} title={error || undefined} onClick={requestSuggestion}>{t("Improve", "تحسين")}</Button>
      <Modal open={open} title={t("Objective wording suggestion", "اقتراح تحسين صياغة الهدف")} onCancel={() => setOpen(false)} footer={result?.needs_improvement ? [
        <Button key="keep" onClick={() => setOpen(false)}>{t("Keep Original", "الاحتفاظ بالأصل")}</Button>,
        <Button key="accept" type="primary" onClick={() => {
          if (result.suggestion) {
            const original = textValue?.[language] || "";
            form.setFieldValue(["objectives", objectiveIndex, "text", language], result.suggestion[language]);
            const englishChanged = language === "en" && result.suggestion.en !== original;
            const arabicChanged = language === "ar" && result.suggestion.ar !== original;
            const kpis = form.getFieldValue(["objectives", objectiveIndex, "kpis"]) || [];
            if (englishChanged) {
              form.setFieldValue(["objectives", objectiveIndex, "kpis"], kpis.map((kpi: ObjectiveDraft["kpis"][number]) => ({ ...kpi, smart: undefined })));
            } else if (arabicChanged) {
              form.setFieldValue(["objectives", objectiveIndex, "kpis"], kpis.map((kpi: ObjectiveDraft["kpis"][number]) => ({
                ...kpi,
                smart: kpi.smart ? { ...kpi.smart, arabic_changed_since_scoring: true } : kpi.smart,
              })));
            }
          }
          setOpen(false);
        }}>{t("Accept Suggestion", "قبول الاقتراح")}</Button>,
      ] : <Button onClick={() => setOpen(false)}>{t("Close", "إغلاق")}</Button>}>
        {result?.needs_improvement && result.suggestion ? <Row gutter={12}>
          <Col xs={24} md={12}>
            <Typography.Text strong>{t("Original", "النص الأصلي")}</Typography.Text>
            <Typography.Paragraph dir={language === "en" ? "ltr" : "rtl"}>{textValue?.[language]}</Typography.Paragraph>
          </Col>
          <Col xs={24} md={12}>
            <Typography.Text strong>{t("Suggestion", "الاقتراح")}</Typography.Text>
            <Typography.Paragraph dir={language === "en" ? "ltr" : "rtl"}>{result.suggestion[language]}</Typography.Paragraph>
          </Col>
        </Row> : <Alert type="success" title={t("The wording is already clear", "الصياغة واضحة بالفعل")} />}
        {result?.reason ? <Typography.Paragraph type="secondary">{result.reason[ar ? "ar" : "en"]}</Typography.Paragraph> : null}
      </Modal>
    </>
  );
}


function ObjectiveModalWordingTools({ form, planId, enabled, language, t }: { form: ReturnType<typeof Form.useForm>[0]; planId?: number; enabled: boolean; language: "en" | "ar"; t: (en: string, arabic: string) => string }) {
  const { message } = App.useApp();
  const objectiveTextEn = Form.useWatch(["text", "en"], form, { preserve: true }) as string | undefined;
  const objectiveTextAr = Form.useWatch(["text", "ar"], form, { preserve: true }) as string | undefined;
  const textValue = { en: objectiveTextEn, ar: objectiveTextAr };
  const categoryId = Form.useWatch("category_id", form, { preserve: true });
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<WordingSuggestionResponse | null>(null);
  const request = async () => {
    const latestValues = form.getFieldsValue(true);
    const latestText = latestValues.text;
    const latestCategoryId = latestValues.category_id;
    if (!enabled || !planId || !latestText?.en?.trim() || !latestText?.ar?.trim() || !latestCategoryId) {
      message.warning("Complete both objective language fields and select a category first.");
      return;
    }
    setLoading(true);
    try {
      const response = await plansApi.wordingSuggestions(planId, { type: "objective", text: { en: latestText.en, ar: latestText.ar }, category_id: Number(latestCategoryId) });
      setResult(response); setOpen(true);
    } catch (error) {
      message.error(error instanceof Error ? error.message : t("Could not suggest objective wording.", "تعذر اقتراح صياغة الهدف."));
    } finally { setLoading(false); }
  };
  return <>
    <Button className="plan-wording-improve-button" type="primary" size="small" loading={loading} disabled={!enabled || !planId || loading} onClick={request}>{t("Improve", "تحسين")}</Button>
    <Modal open={open} title={t("Objective wording suggestion", "اقتراح تحسين صياغة الهدف")} width={760} onCancel={() => setOpen(false)} footer={result?.needs_improvement && result.suggestion ? [
      <Button key="keep" onClick={() => setOpen(false)}>{t("Keep Original", "الاحتفاظ بالأصل")}</Button>,
      <Button key="accept" type="primary" onClick={() => { form.setFieldValue(["text", language], result.suggestion![language]); setOpen(false); }}>{t("Accept Suggestion", "قبول الاقتراح")}</Button>,
    ] : <Button onClick={() => setOpen(false)}>{t("Close", "إغلاق")}</Button>}>
      {result?.needs_improvement && result.suggestion ? <Row gutter={[12, 12]}>
        <Col xs={24} md={12}><Card size="small" title={t("Original", "النص الأصلي")}><Typography.Paragraph dir={language === "en" ? "ltr" : "rtl"}>{textValue?.[language]}</Typography.Paragraph></Card></Col>
        <Col xs={24} md={12}><Card size="small" title={t("Suggested", "الصياغة المقترحة")}><Typography.Paragraph dir={language === "en" ? "ltr" : "rtl"}>{result.suggestion[language]}</Typography.Paragraph></Card></Col>
      </Row> : <Alert type="success" showIcon title={t("The wording is already clear", "الصياغة واضحة بالفعل")} />}
    </Modal>
  </>;
}

function ObjectiveModalKpiAiTools({ form, kpiIndex, planId, enabled, t }: { form: ReturnType<typeof Form.useForm>[0]; kpiIndex: number; planId?: number; enabled: boolean; t: (en: string, arabic: string) => string }) {
  const { message } = App.useApp();
  const nameEn = Form.useWatch(["kpis", kpiIndex, "name", "en"], form, { preserve: true }) as string | undefined;
  const nameAr = Form.useWatch(["kpis", kpiIndex, "name", "ar"], form, { preserve: true }) as string | undefined;
  const objectiveTextEn = Form.useWatch(["text", "en"], form, { preserve: true }) as string | undefined;
  const objectiveTextAr = Form.useWatch(["text", "ar"], form, { preserve: true }) as string | undefined;
  const name = { en: nameEn, ar: nameAr };
  const objectiveText = { en: objectiveTextEn, ar: objectiveTextAr };
  const categoryId = Form.useWatch("category_id", form);
  const measurementType = Form.useWatch(["kpis", kpiIndex, "measurement_type"], form);
  const direction = Form.useWatch(["kpis", kpiIndex, "direction"], form);
  const target = Form.useWatch(["kpis", kpiIndex, "target"], form);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysis, setAnalysis] = useState<{ status?: string; score?: number | null } | null>(null);
  const runAnalysis = async () => {
    if (!planId || !name?.en?.trim() || !measurementType || !direction || target == null || !objectiveText?.en?.trim() || !categoryId) return;
    setAnalysisLoading(true);
    try {
      const response = await plansApi.smartAnalysis(planId, { kpi: { name: { en: name.en, ar: name.ar || "" }, measurement_type: measurementType, direction, target: Number(target) }, objective: { text: { en: objectiveText.en, ar: objectiveText.ar || "" }, category_id: Number(categoryId) } });
      setAnalysis(response);
      if (response.cached) message.info(t("This content was already analysed.", "تم تحليل هذا المحتوى من قبل."));
    } catch (error) { message.error(error instanceof Error ? error.message : t("Could not run SMART Analysis.", "تعذر تشغيل تحليل SMART.")); }
    finally { setAnalysisLoading(false); }
  };
  return <>
    {planId && enabled ? <Space wrap style={{ marginTop: -8, marginBottom: 12 }}>
      <Button size="small" type="primary" loading={analysisLoading} disabled={analysisLoading || !name?.en?.trim() || !measurementType || !direction || target == null || !objectiveText?.en?.trim() || !categoryId} onClick={runAnalysis}>{t("SMART Analysis", "تحليل SMART")}</Button>
      {analysis ? <Tag color={analysis.status === "passed" ? "success" : analysis.status === "below_threshold" ? "warning" : "default"}>{analysis.score != null ? `${analysis.score}/100 · ` : ""}{analysis.status}</Tag> : null}
    </Space> : null}

  </>;
}

function ObjectiveModalKpiWordingSuffix({ form, kpiIndex, planId, enabled, language, t }: { form: ReturnType<typeof Form.useForm>[0]; kpiIndex: number; planId?: number; enabled: boolean; language: "en" | "ar"; t: (en: string, arabic: string) => string }) {
  const { message } = App.useApp();
  const nameEn = Form.useWatch(["kpis", kpiIndex, "name", "en"], form, { preserve: true }) as string | undefined;
  const nameAr = Form.useWatch(["kpis", kpiIndex, "name", "ar"], form, { preserve: true }) as string | undefined;
  const objectiveTextEn = Form.useWatch(["text", "en"], form, { preserve: true }) as string | undefined;
  const objectiveTextAr = Form.useWatch(["text", "ar"], form, { preserve: true }) as string | undefined;
  const name = { en: nameEn, ar: nameAr };
  const objectiveText = { en: objectiveTextEn, ar: objectiveTextAr };
  const measurementType = Form.useWatch(["kpis", kpiIndex, "measurement_type"], form);
  const direction = Form.useWatch(["kpis", kpiIndex, "direction"], form);
  const target = Form.useWatch(["kpis", kpiIndex, "target"], form);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<WordingSuggestionResponse | null>(null);
  const request = async () => {
    const latestValues = form.getFieldsValue(true);
    const latestName = latestValues.kpis?.[kpiIndex]?.name;
    const latestObjectiveText = latestValues.text;
    const latestKpi = latestValues.kpis?.[kpiIndex];
    if (!enabled || !planId || !latestName?.en?.trim() || !latestName?.ar?.trim() || !latestObjectiveText?.en?.trim() || !latestObjectiveText?.ar?.trim() || latestKpi?.target == null) {
      message.warning("Complete both KPI and objective language fields and enter a target first.");
      return;
    }
    setLoading(true);
    try {
      const response = await plansApi.wordingSuggestions(planId, { type: "kpi", text: { en: latestName.en, ar: latestName.ar }, objective_text: { en: latestObjectiveText.en, ar: latestObjectiveText.ar }, kpi: { measurement_type: latestKpi.measurement_type, direction: latestKpi.direction, target: Number(latestKpi.target) } });
      setResult(response); setOpen(true);
    } catch (error) { message.error(error instanceof Error ? error.message : t("Could not suggest KPI wording.", "تعذر اقتراح صياغة المؤشر.")); }
    finally { setLoading(false); }
  };
  return <>
    <Button className="plan-wording-improve-button" type="primary" size="small" loading={loading} disabled={!enabled || !planId || loading} onClick={request}>{t("Improve", "تحسين")}</Button>
    <Modal open={open} title={t("KPI wording suggestion", "اقتراح تحسين صياغة المؤشر")} width={760} onCancel={() => setOpen(false)} footer={result?.needs_improvement && result.suggestion ? [
      <Button key="keep" onClick={() => setOpen(false)}>{t("Keep Original", "الاحتفاظ بالأصل")}</Button>,
      <Button key="accept" type="primary" onClick={() => { form.setFieldValue(["kpis", kpiIndex, "name", language], result.suggestion![language]); setOpen(false); }}>{t("Accept Suggestion", "قبول الاقتراح")}</Button>,
    ] : <Button onClick={() => setOpen(false)}>{t("Close", "إغلاق")}</Button>}>
      {result?.needs_improvement && result.suggestion ? <Row gutter={[12, 12]}>
        <Col xs={24} md={12}><Card size="small" title={t("Original", "النص الأصلي")}><Typography.Paragraph dir={language === "en" ? "ltr" : "rtl"}>{name?.[language]}</Typography.Paragraph></Card></Col>
        <Col xs={24} md={12}><Card size="small" title={t("Suggested", "الصياغة المقترحة")}><Typography.Paragraph dir={language === "en" ? "ltr" : "rtl"}>{result.suggestion[language]}</Typography.Paragraph></Card></Col>
      </Row> : <Alert type="success" showIcon title={t("The wording is already clear", "الصياغة واضحة بالفعل")} />}
    </Modal>
  </>;
}

export function PlanContentEditor({
  initialObjectives,
  categories,
  units,
  ar,
  loading,
  openComments,
  onSave,
  addObjectiveRequest = 0,
  modalOnly = false,
  planId,
  canUseObjectiveBank = false,
  serverFieldErrors = {},
  saveAsDraft = true,
  canAnalyzeSmart = false,
  canOverrideSmart = false,
}: Props) {
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const { token } = theme.useToken();
  const { modal } = App.useApp();

  const kpiPanelStyle: CSSProperties = { marginBottom: 12, background: token.colorFillAlter, borderRadius: token.borderRadiusLG, border: "none" };
  const [form] = Form.useForm<{ objectives: ObjectiveDraft[] }>();
  const [objectiveModalOpen, setObjectiveModalOpen] = useState(false);
  const [objectiveBankOpen, setObjectiveBankOpen] = useState(false);
  const [objectiveBankSearch, setObjectiveBankSearch] = useState("");
  const [objectiveBankCategoryId, setObjectiveBankCategoryId] = useState<number | undefined>();
  const objectiveBankQuery = useInfiniteQuery({
    queryKey: ["plans", planId, "objective-bank", objectiveBankSearch, objectiveBankCategoryId],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => plansApi.objectiveBank(planId!, {
      page: pageParam,
      per_page: 100,
      "filter[search]": objectiveBankSearch || undefined,
      "filter[category_id]": objectiveBankCategoryId,
    }),
    getNextPageParam: (lastPage: any, allPages) => {
      const currentPage = Number(lastPage?.meta?.current_page ?? lastPage?.current_page ?? allPages.length);
      const lastPageNumber = Number(lastPage?.meta?.last_page ?? lastPage?.last_page);
      if (Number.isFinite(lastPageNumber) && lastPageNumber > 0) {
        return currentPage < lastPageNumber ? currentPage + 1 : undefined;
      }
      const lastEntries = Array.isArray(lastPage) ? lastPage : Array.isArray(lastPage?.data) ? lastPage.data : [];
      return lastEntries.length === 100 ? currentPage + 1 : undefined;
    },
    enabled: (objectiveModalOpen || objectiveBankOpen) && Boolean(planId) && canUseObjectiveBank,
  });
  const objectiveBankEntries = objectiveBankQuery.data?.pages.flatMap((page: any) =>
    Array.isArray(page) ? page : Array.isArray(page?.data) ? page.data : [],
  ) as ObjectiveBankEntry[] | undefined;
  const objectiveBankOptions = (objectiveBankEntries || []).map((entry) => ({
    value: entry.id,
    label: bilingual(entry.text, ar),
    entry,
  }));
  const selectObjectiveBankEntry = (entryId: number) => {
    const entry = objectiveBankEntries?.find((item) => item.id === entryId);
    if (!entry) return;
    const kpis = entry.kpis || [];
    const baseWeight = kpis.length ? Math.floor(100 / kpis.length) : 0;
    const remainder = kpis.length ? 100 - baseWeight * kpis.length : 0;
    objectiveForm.setFieldsValue({
      category_id: entry.category?.id,
      text: { en: entry.text?.en || "", ar: entry.text?.ar || "" },
      kpis: kpis.map((kpi, index) => ({
        name: { en: kpi.name?.en || "", ar: kpi.name?.ar || "" },
        measurement_type: kpi.measurement_type || "number_amount",
        unit: kpi.unit || "count",
        direction: kpi.direction === "lower" ? "lower" : "higher",
        target: kpi.target == null ? null : Number(kpi.target),
        baseline: null,
        weight_pct: undefined,
      })),
    });
  };
  const [objectiveFormKey, setObjectiveFormKey] = useState(0);
  const [handledAddRequest, setHandledAddRequest] = useState(addObjectiveRequest);
  const [activeObjectiveKeys, setActiveObjectiveKeys] = useState<string[]>([]);
  const [activeKpiKeys, setActiveKpiKeys] = useState<Record<string, string[]>>({});
  const [objectiveForm] = Form.useForm();
  const [bulkWordingOpen, setBulkWordingOpen] = useState(false);
  const [bulkWordingLoading, setBulkWordingLoading] = useState(false);
  const [bulkWordingItems, setBulkWordingItems] = useState<BulkWordingItem[]>([]);
  const [bulkSelectedKeys, setBulkSelectedKeys] = useState<string[]>([]);
  const [activeModalKpiKeys, setActiveModalKpiKeys] = useState<string[]>(["0"]);
  const closeObjectiveModal = () => {
    const values = objectiveForm.getFieldsValue(true);
    const hasEnteredData = Boolean(
      values.category_id ||
      values.text?.en?.trim() ||
      values.text?.ar?.trim() ||
      (values.kpis || []).some((kpi: ObjectiveDraft["kpis"][number]) =>
        kpi?.name?.en?.trim() ||
        kpi?.name?.ar?.trim() ||
        kpi?.measurement_type !== "number_amount" ||
        kpi?.direction !== "higher" ||
        kpi?.target != null ||
        kpi?.weight_pct != null
      )
    );
    const discardAndClose = () => {
      objectiveForm.resetFields();
      setActiveModalKpiKeys(["0"]);
      setObjectiveModalOpen(false);
    };
    if (!hasEnteredData) {
      discardAndClose();
      return;
    }
    modal.confirm({
      title: t("Discard objective changes?", "تجاهل التغييرات؟"),
      content: t(
        "Closing this window will discard all entered objective and KPI data. Are you sure you want to close it?",
        "إغلاق النافذة سيؤدي إلى فقدان جميع بيانات الهدف ومؤشرات الأداء التي أدخلتها. هل تريد المتابعة؟"
      ),
      okText: t("Discard and close", "تجاهل وإغلاق"),
      cancelText: t("Continue editing", "متابعة التعديل"),
      okButtonProps: { danger: true },
      onOk: discardAndClose,
    });
  };
  const runBulkWordingSuggestions = async () => {
    if (!planId || !canAnalyzeSmart || bulkWordingLoading) return;
    const values = objectiveForm.getFieldsValue(true);
    const items: BulkWordingItem[] = [];
    setBulkWordingLoading(true);
    try {
      if (values.text?.en?.trim() && values.text?.ar?.trim() && values.category_id) {
        try {
          const result = await plansApi.wordingSuggestions(planId, { type: "objective", text: { en: values.text.en, ar: values.text.ar }, category_id: Number(values.category_id) });
          items.push({ key: "objective", label: t("Objective", "الهدف"), target: "objective", original: { en: values.text.en, ar: values.text.ar }, suggestion: result.suggestion || undefined, needsImprovement: result.needs_improvement });
        } catch (error) { items.push({ key: "objective", label: t("Objective", "الهدف"), target: "objective", original: { en: values.text.en, ar: values.text.ar }, needsImprovement: false, error: error instanceof Error ? error.message : t("Request failed", "فشل الطلب") }); }
      }
      for (const [index, kpi] of (values.kpis || []).entries()) {
        if (!kpi?.name?.en?.trim() || !kpi?.name?.ar?.trim()) continue;
        if (kpi.target == null) {
          items.push({ key: "kpi-" + index, label: t("KPI", "مؤشر الأداء") + " " + (index + 1), target: "kpi", index, original: { en: kpi.name.en, ar: kpi.name.ar }, needsImprovement: false, error: t("Enter a target before requesting wording suggestions.", "أدخل المستهدف قبل طلب تحسين الصياغة.") });
          continue;
        }
        try {
          const result = await plansApi.wordingSuggestions(planId, { type: "kpi", text: { en: kpi.name.en, ar: kpi.name.ar }, objective_text: { en: values.text?.en || "", ar: values.text?.ar || "" }, kpi: { measurement_type: kpi.measurement_type, direction: kpi.direction, target: kpi.target == null ? null : Number(kpi.target) } });
          items.push({ key: "kpi-" + index, label: t("KPI", "مؤشر الأداء") + " " + (index + 1), target: "kpi", index, original: { en: kpi.name.en, ar: kpi.name.ar }, suggestion: result.suggestion || undefined, needsImprovement: result.needs_improvement });
        } catch (error) { items.push({ key: "kpi-" + index, label: t("KPI", "مؤشر الأداء") + " " + (index + 1), target: "kpi", index, original: { en: kpi.name.en, ar: kpi.name.ar }, needsImprovement: false, error: error instanceof Error ? error.message : t("Request failed", "فشل الطلب") }); }
      }
      setBulkWordingItems(items);
      setBulkSelectedKeys(items.filter((item) => item.needsImprovement && item.suggestion).map((item) => item.key));
      setBulkWordingOpen(true);
    } finally { setBulkWordingLoading(false); }
  };
  const applySelectedBulkSuggestions = () => {
    const selected = new Set(bulkSelectedKeys);
    const currentText = objectiveForm.getFieldValue("text") || { en: "", ar: "" };
    const objectiveItem = bulkWordingItems.find((item) => item.key === "objective" && selected.has(item.key) && item.suggestion);
    if (objectiveItem?.suggestion) {
      const englishChanged = objectiveItem.suggestion.en !== currentText.en;
      const arabicChanged = objectiveItem.suggestion.ar !== currentText.ar;
      objectiveForm.setFieldValue("text", objectiveItem.suggestion);
      const kpis = objectiveForm.getFieldValue("kpis") || [];
      if (englishChanged) objectiveForm.setFieldValue("kpis", kpis.map((kpi: ObjectiveDraft["kpis"][number]) => ({ ...kpi, smart: undefined })));
      else if (arabicChanged) objectiveForm.setFieldValue("kpis", kpis.map((kpi: ObjectiveDraft["kpis"][number]) => ({ ...kpi, smart: kpi.smart ? { ...kpi.smart, arabic_changed_since_scoring: true } : kpi.smart })));
    }
    bulkWordingItems.filter((item) => item.target === "kpi" && item.index !== undefined && selected.has(item.key) && item.suggestion).forEach((item) => {
      const current = objectiveForm.getFieldValue(["kpis", item.index!]) || {};
      const englishChanged = item.suggestion!.en !== current.name?.en;
      const arabicChanged = item.suggestion!.ar !== current.name?.ar;
      objectiveForm.setFieldValue(["kpis", item.index!, "name"], item.suggestion);
      if (englishChanged) objectiveForm.setFieldValue(["kpis", item.index!, "smart"], undefined);
      else if (arabicChanged && current.smart) objectiveForm.setFieldValue(["kpis", item.index!, "smart"], { ...current.smart, arabic_changed_since_scoring: true });
    });
    setBulkWordingOpen(false);
  };
  const addAndSaveRef = useRef(false);
  const addObjectiveRef = useRef<((value: ObjectiveDraft) => void) | null>(null);
  const measurementTypes = (units as KpiUnitsMeta).measurement_types || [];
  const directions = (units as KpiUnitsMeta).directions || ["higher", "lower"];
  const maxPercentageTarget = Number((units as KpiUnitsMeta).max_percentage_target ?? 1000);
  const defaultKpiUnit =
    measurementTypes.find((item) => item.value === "number_amount")?.units?.[0]?.value || "count";
  const objectiveInitialValues = {
    text: { en: "", ar: "" },
    category_id: undefined as number | undefined,
    kpis: [{
      name: { en: "", ar: "" },
      measurement_type: "number_amount",
      unit: defaultKpiUnit,
      direction: "higher" as const,
      target: null,
      baseline: null,
    }],
  };
  const watchedObjectives = Form.useWatch("objectives", form) || [];
  const objectiveWeights = watchedObjectives.map((objective: ObjectiveDraft) =>
    (objective?.kpis || []).reduce((sum, kpi) => sum + (Number(kpi?.weight_pct) || 0), 0),
  );
  const totalObjectiveWeight = objectiveWeights.reduce((sum, weight) => sum + weight, 0);
  const objectiveWeightProgress = Math.max(0, Math.min(100, totalObjectiveWeight));
  const totalObjectiveWeightValid = Math.abs(totalObjectiveWeight - 100) < 0.01;
  const totalObjectiveWeightExceeded = totalObjectiveWeight > 100.01;

  // Parent increments addObjectiveRequest to open the modal (adjust state during render).
  if (addObjectiveRequest !== handledAddRequest) {
    setHandledAddRequest(addObjectiveRequest);
    if (addObjectiveRequest > 0) {
      setObjectiveFormKey((key) => key + 1);
      setObjectiveModalOpen(true);
    }
  }

  useEffect(() => {
    form.setFieldsValue({ objectives: initialObjectives || [] });
  }, [form]);

  useEffect(() => {
    const fields = Object.entries(serverFieldErrors).map(([path, errors]) => ({
      name: path.split(".").map((part) => /^\d+$/.test(part) ? Number(part) : part),
      errors: errors || [],
    }));
    if (fields.length) form.setFields(fields as any);
  }, [form, serverFieldErrors]);

  return (
    <Form
      id="plan-content-editor-form"
      form={form}
      layout="vertical"
      initialValues={{ objectives: initialObjectives }}
      onFinish={() => {
        // Read the complete Form store so newly added Form.List rows are included,
        // even when their Collapse panels are currently closed.
        const values = form.getFieldsValue(true);
        onSave(Array.isArray(values.objectives) ? values.objectives : []);
      }}
    >
      {!modalOnly ? (
        <div className="plan-content-editor-form-content">
      <InlineComments openComments={openComments} target="plan" ar={ar} />
      <div className="plan-content-editor-section-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
        <Typography.Title level={5} style={{ margin: 0 }}>
          {t("Objectives & KPIs", "الأهداف ومؤشرات الأداء")}
        </Typography.Title>
        {canUseObjectiveBank && planId ? <Button onClick={() => setObjectiveBankOpen(true)}>{t("Browse objective bank", "تصفح مكتبة الأهداف")}</Button> : null}

      </div>
      <div className="plan-content-editor-toolbar">
        <div className="plan-content-editor-weight-progress">
          <div className="plan-content-editor-weight-heading">
            <Typography.Text strong>{t("Total objective weight", "إجمالي أوزان الأهداف")}</Typography.Text>
            <Typography.Text strong className={totalObjectiveWeightValid ? "is-complete" : "is-incomplete"}>
              {totalObjectiveWeight.toLocaleString(ar ? "ar-EG" : "en-US", { maximumFractionDigits: 2 })}% / 100%
            </Typography.Text>
          </div>
          <Progress
            percent={objectiveWeightProgress}
            showInfo={false}
            status={totalObjectiveWeightExceeded ? "exception" : totalObjectiveWeightValid ? "success" : "active"}
            strokeColor={totalObjectiveWeightExceeded ? "#dc2626" : totalObjectiveWeightValid ? "#16a34a" : "#163366"}
            railColor="#e8edf4"
            size={{ height: 9 }}
          />
          <Typography.Text type="secondary" className="plan-content-editor-weight-hint">
            {totalObjectiveWeightExceeded
              ? t("Objective weights exceed 100%. Reduce the total before submitting.", "إجمالي أوزان الأهداف تجاوز 100%. قلل الإجمالي قبل الإرسال.")
              : totalObjectiveWeightValid
                ? t("Objective weights are complete. The plan is ready for submission.", "اكتمل إجمالي أوزان الأهداف. الخطة جاهزة للإرسال.")
                : t("The total weight of all objectives must equal 100% before submission.", "يجب أن يساوي مجموع أوزان جميع الأهداف 100% قبل الإرسال.")}
          </Typography.Text>
        </div>
      </div>

      <Form.List name="objectives">
        {(fields, { add, remove }) => {
          addObjectiveRef.current = add;
          return (
            <>
              {fields.length ? (
                <Collapse
                  bordered={false}
                  activeKey={activeObjectiveKeys}
                  onChange={(keys) => setActiveObjectiveKeys(Array.isArray(keys) ? keys.map(String) : [String(keys)])}
                  items={fields.map((field) => {
                    const objectiveId = form.getFieldValue(["objectives", field.name, "id"]);
                    const objectiveCategoryId = form.getFieldValue(["objectives", field.name, "category_id"]);
                    const categoryLabel = bilingual(categories.find((item) => item.id === objectiveCategoryId)?.name, ar);
                    const kpiCount = (form.getFieldValue(["objectives", field.name, "kpis"]) || []).length;
                    return {
                      key: String(field.name),
                      label: (
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, width: "100%", flexWrap: "wrap" }}>
                          <Space wrap size={8}>
                            <Typography.Text strong>{`${t("Objective", "الهدف")} ${field.name + 1}`}</Typography.Text>
                            {objectiveId ? <Tag color="geekblue">{t("KPI editing", "تعديل المؤشرات")}</Tag> : <Tag color="success">{t("New", "جديد")}</Tag>}
                            {categoryLabel ? <Tag className="objective-category-tag">{categoryLabel}</Tag> : null}
                          </Space>
                          <Space wrap size={8}>
                            <Tag color="cyan">{kpiCount} {t("KPIs", "مؤشرات")}</Tag>
                            <Tag color="blue">
                              {(objectiveWeights[field.name] || 0).toLocaleString(ar ? "ar-EG" : "en-US", { maximumFractionDigits: 2 })}%
                            </Tag>
                          </Space>
                        </div>
                      ),
                      extra: (
                        <Popconfirm
                          title={t("Delete objective?", "حذف الهدف؟")}
                          description={t("All KPIs under this objective will also be deleted.", "سيتم حذف جميع مؤشرات الأداء التابعة لهذا الهدف أيضاً.")}
                          okText={t("Delete", "حذف")}
                          cancelText={t("Keep", "إلغاء")}
                          okButtonProps={{ danger: true }}
                          onConfirm={() => remove(field.name)}
                        >
                          <Button danger type="text" size="small" icon={<DeleteOutlined />}>
                            {t("Delete", "حذف")}
                          </Button>
                        </Popconfirm>
                      ),
                      children: (
                        <div style={{ padding: "4px 2px 8px" }}>

                          <InlineComments openComments={openComments} target="objective" id={objectiveId} ar={ar} />
                          <Form.Item name={[field.name, "id"]} hidden>
                            <Input />
                          </Form.Item>
                          <Form.Item name={[field.name, "category_inactive"]} hidden><Input /></Form.Item>
                          <Form.Item
                            name={[field.name, "category_id"]}
                            label={t("Category", "التصنيف")}
                            extra={form.getFieldValue(["objectives", field.name, "category_inactive"]) ? t("The bank category is inactive. Select an active category to continue.", "تصنيف الهدف من المكتبة غير نشط. اختر تصنيفاً نشطاً للمتابعة.") : undefined}
                            rules={[{ required: true, message: t("Category is required", "التصنيف مطلوب") }, { validator: async (_, value) => { const selected = categories.find((item) => item.id === value); const isInactive = selected?.active === false || form.getFieldValue(["objectives", field.name, "category_inactive"]) === true; if (isInactive) throw new Error(t("This category is inactive. Choose an active category before saving.", "هذا التصنيف غير نشط. اختر تصنيفاً نشطاً قبل الحفظ.")); } }]}
                          >
                            <Select
                              showSearch
                              disabled={Boolean(form.getFieldValue(["objectives", field.name, "id"]))}
                              placeholder={t("Select objective category", "اختر تصنيف الهدف")}
                              optionFilterProp="label"
                              options={categories.map((category) => ({
                                value: category.id,
                                label: bilingual(category.name, ar),
                              }))}
                              onChange={() => form.setFieldValue(["objectives", field.name, "category_inactive"], false)}
                            />
                          </Form.Item>
                          <Form.Item
                            name={[field.name, "text", "en"]}
                            label={t("Objective text (English)", "نص الهدف (بالإنجليزية)")}
                            rules={[{ required: true, whitespace: true, max: 2000, message: t("English objective text is required (max 2,000 characters).", "نص الهدف بالإنجليزية مطلوب (بحد أقصى 2000 حرف).") }]}
                          >
                            <Input dir="ltr" disabled={Boolean(form.getFieldValue(["objectives", field.name, "id"]))} placeholder="Enter objective in English" suffix={planId && !Boolean(form.getFieldValue(["objectives", field.name, "id"])) ? <ObjectiveWordingTools objectiveIndex={field.name} planId={planId} ar={ar} language="en" t={t} /> : null} />
                          </Form.Item>
                          <Form.Item
                            name={[field.name, "text", "ar"]}
                            label={t("Objective text (Arabic)", "نص الهدف (بالعربية)")}
                            rules={[{ required: true, whitespace: true, max: 2000, message: t("Arabic objective text is required (max 2,000 characters).", "نص الهدف بالعربية مطلوب (بحد أقصى 2000 حرف).") }]}
                          >
                            <Input dir="rtl" disabled={Boolean(form.getFieldValue(["objectives", field.name, "id"]))} placeholder="أدخل الهدف بالعربية" suffix={planId && !Boolean(form.getFieldValue(["objectives", field.name, "id"])) ? <ObjectiveWordingTools objectiveIndex={field.name} planId={planId} ar={ar} language="ar" t={t} /> : null} />
                          </Form.Item>
                          <Form.List name={[field.name, "kpis"]}>
                            {(kpiFields, kpiOps) => (
                              <Space orientation="vertical" style={{ width: "100%" }} size={14}>
                                <Collapse
                                  bordered={false}
                                  expandIconPlacement="end"
                                  className="plan-kpi-collapse"
                  style={{ background: token.colorBgContainer }}
                                  style={{ background: token.colorBgContainer }}
                  expandIcon={({ isActive }) => <CaretRightOutlined rotate={isActive ? 90 : 0} style={{ color: token.colorPrimary, fontSize: 13, transition: "transform .2s" }} />}
                                  activeKey={activeKpiKeys[String(field.name)] || []}
                                  onChange={(keys) => setActiveKpiKeys((current) => ({
                                    ...current,
                                    [String(field.name)]: Array.isArray(keys) ? keys.map(String) : [String(keys)],
                                  }))}
                                  items={kpiFields.map((kpiField, kpiIndex) => ({
                                    key: String(kpiField.name),
                                    label: t("KPI", "مؤشر الأداء") + " " + (kpiIndex + 1),
                                    style: kpiPanelStyle,
                                    extra: kpiFields.length > 1 ? (
                                      <Popconfirm title={t("Delete KPI?", "حذف مؤشر الأداء؟")} description={t("This KPI will be removed from this objective.", "سيتم حذف مؤشر الأداء من هذا الهدف.")} okText={t("Delete", "حذف")} cancelText={t("Keep", "إلغاء")} okButtonProps={{ danger: true }} onConfirm={() => kpiOps.remove(kpiField.name)}>
                                        <Button className="plan-kpi-delete-button" danger type="text" size="small" icon={<DeleteOutlined />} onClick={(event) => event.stopPropagation()}>{t("Delete", "حذف")}</Button>
                                      </Popconfirm>
                                    ) : null,
                                    children: (
                                      <KpiFields
                                        objectiveIndex={field.name}
                                        kpiField={kpiField}
                                        measurementTypes={measurementTypes}
                                        directions={directions}
                                        maxPercentageTarget={maxPercentageTarget}
                                        ar={ar}
                                        t={t}
                                        canRemove={false}
                                        onRemove={() => kpiOps.remove(kpiField.name)}
                                        openComments={openComments}
                                        planId={planId}
                                        canAnalyzeSmart={canAnalyzeSmart}
                                        canOverrideSmart={canOverrideSmart}
                                      />
                                    ),
                                  }))}
                                />
                                <Button
                                  type="dashed"
                                  icon={<PlusOutlined />}
                                  onClick={() =>
                                    kpiOps.add({
                                      name: { en: "", ar: "" },
                                      measurement_type: "number_amount",
                                      unit: "count",
                                      direction: "higher",
                                      target: null,
                                      baseline: null,
                                      weight_pct: 0,
                                    })
                                  }
                                >
                                  {t("Add KPI", "إضافة مؤشر")}
                                </Button>
                              </Space>
                            )}
                          </Form.List>
                        </div>
                      ),
                    };
                  })}
                />
              ) : (
                <Card size="small" style={{ textAlign: "center", color: "rgba(0,0,0,.45)" }}>
                  {t("No objectives added yet. Use Add objective to get started.", "لم تتم إضافة أهداف بعد. اضغط على إضافة هدف للبدء.")}
                </Card>
              )}
            </>
          );
        }}
      </Form.List>
        </div>
      ) : null}

      <Drawer
        title={t("Objective bank", "مكتبة الأهداف")}
        open={objectiveBankOpen}
        onClose={() => setObjectiveBankOpen(false)}
        size="large"
        destroyOnHidden
      >
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <Input.Search allowClear value={objectiveBankSearch} maxLength={200} onChange={(event) => setObjectiveBankSearch(event.target.value)} placeholder={t("Search objectives in English or Arabic", "ابحث عن الأهداف بالعربية أو الإنجليزية")} />
          <Select allowClear showSearch optionFilterProp="label" value={objectiveBankCategoryId} onChange={setObjectiveBankCategoryId} placeholder={t("All categories", "كل التصنيفات")} style={{ width: "100%" }} options={categories.map((category) => ({ value: category.id, label: bilingual(category.name, ar) }))} />
          {objectiveBankQuery.isLoading ? <Skeleton active /> : null}
          {objectiveBankQuery.isError ? <Alert type="error" showIcon title={t("Objective bank is unavailable", "مكتبة الأهداف غير متاحة")} description={(objectiveBankQuery.error as Error).message} /> : null}
          {(() => {
            const entries = objectiveBankEntries || [];
            if (!objectiveBankQuery.isLoading && !objectiveBankQuery.isError && !entries.length) return <Empty description={t("No saved objectives yet. Entries appear after employees approve their plans.", "لا توجد أهداف محفوظة بعد. تظهر الأهداف هنا بعد اعتماد الموظفين لخططهم.")} />;
            return entries.map((entry: ObjectiveBankEntry) => (
              <Card key={entry.id} size="small" title={bilingual(entry.text, ar)} extra={<Tag>{bilingual(entry.category?.name, ar)}</Tag>}>
                <Space orientation="vertical" size={8} style={{ width: "100%" }}>
                  <Typography.Text type="secondary">{entry.department ? bilingual(entry.department.name, ar) : t("No department", "بدون إدارة")}</Typography.Text>
                  {(entry.kpis || []).map((kpi) => <Typography.Text key={kpi.id}>• {bilingual(kpi.name, ar)}</Typography.Text>)}
                  <Button type="primary" block onClick={() => {
                    const newIndex = form.getFieldValue("objectives")?.length || 0;
                    addObjectiveRef.current?.({
                      category_id: entry.category.id,
                      category_inactive: entry.category.active === false,
                      text: { en: entry.text.en, ar: entry.text.ar },
                      kpis: (entry.kpis || []).map((kpi) => ({
                        name: { en: kpi.name.en, ar: kpi.name.ar },
                        measurement_type: kpi.measurement_type,
                        unit: kpi.unit,
                        direction: kpi.direction,
                        target: kpi.target == null ? null : Number(kpi.target),
                        baseline: null,
                        weight_pct: undefined,
                      })),
                    } as ObjectiveDraft);
                    setActiveObjectiveKeys((current) => [...current, String(newIndex)]);
                    setObjectiveBankOpen(false);
                  }}>{t("Add to plan", "إضافة إلى الخطة")}</Button>
                </Space>
              </Card>
            ));
          })()}
        </Space>
      </Drawer>

      <Modal open={bulkWordingOpen} title={t("Review all wording suggestions", "مراجعة اقتراحات تحسين الصياغة")} width={860} onCancel={() => setBulkWordingOpen(false)} footer={[
        <Button key="cancel" onClick={() => setBulkWordingOpen(false)}>{t("Cancel", "إلغاء")}</Button>,
        <Button key="apply" type="primary" disabled={!bulkSelectedKeys.length} onClick={applySelectedBulkSuggestions}>{t("Apply selected", "تطبيق المحدد")} ({bulkSelectedKeys.length})</Button>,
      ]}>
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <Typography.Text type="secondary">{t("Select only the suggestions you want to apply. Unselected text will remain unchanged.", "اختر الاقتراحات التي تريد تطبيقها فقط. النصوص غير المحددة ستظل كما هي.")}</Typography.Text>
          {bulkWordingItems.map((item) => (
            <Card key={item.key} size="small" title={<Space>{item.needsImprovement && item.suggestion ? <Checkbox checked={bulkSelectedKeys.includes(item.key)} onChange={(event) => setBulkSelectedKeys((current) => event.target.checked ? [...current, item.key] : current.filter((key) => key !== item.key))} /> : null}<Typography.Text strong>{item.label}</Typography.Text>{item.error ? <Tag color="error">{t("Failed", "فشل")}</Tag> : item.needsImprovement ? <Tag color="warning">{t("Needs improvement", "يحتاج تحسين")}</Tag> : <Tag color="success">{t("Already clear", "واضح بالفعل")}</Tag>}</Space>}>
              {item.error ? <Typography.Text type="danger">{item.error}</Typography.Text> : item.suggestion && item.needsImprovement ? <Row gutter={[12, 12]}>
                <Col xs={24} md={12}><Typography.Text type="secondary">{t("Original", "الأصل")}</Typography.Text><Typography.Paragraph dir="ltr">{item.original.en}</Typography.Paragraph><Typography.Paragraph dir="rtl">{item.original.ar}</Typography.Paragraph></Col>
                <Col xs={24} md={12}><Typography.Text type="secondary">{t("Suggested", "المقترح")}</Typography.Text><Typography.Paragraph dir="ltr">{item.suggestion.en}</Typography.Paragraph><Typography.Paragraph dir="rtl">{item.suggestion.ar}</Typography.Paragraph></Col>
              </Row> : <Typography.Text type="secondary">{t("No changes are needed.", "لا توجد حاجة لتعديل الصياغة.")}</Typography.Text>}
            </Card>
          ))}
        </Space>
      </Modal>
      <Modal
        open={objectiveModalOpen}
        title={t("Add objective", "إضافة هدف")}
        width={820}
        onCancel={closeObjectiveModal}
        footer={
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, width: "100%", flexWrap: "wrap" }}>
            <Space size={8} wrap>
              <Button onClick={closeObjectiveModal}>
                {t("Cancel", "إلغاء")}
              </Button>
              {planId && canAnalyzeSmart ? <Button type="primary" loading={bulkWordingLoading} disabled={bulkWordingLoading} onClick={runBulkWordingSuggestions}>{t("Improve all", "تحسين الكل")}</Button> : null}
            </Space>
            <Space size={8} wrap>
              {!modalOnly ? (
                <Button
                  onClick={() => {
                    addAndSaveRef.current = false;
                    objectiveForm.submit();
                  }}
                >
                  {t("Add objective", "إضافة الهدف")}
                </Button>
              ) : null}
              <Button
                type="primary"
                loading={loading}
                onClick={() => {
                  addAndSaveRef.current = true;
                  objectiveForm.submit();
                }}
              >
                {saveAsDraft ? t("Add & Save Draft", "إضافة وحفظ كمسودة") : t("Add & Save", "إضافة وحفظ")}
              </Button>
            </Space>
          </div>
        }
        forceRender
      >
        <Form
          key={objectiveFormKey}
          form={objectiveForm}
          layout="vertical"
          initialValues={objectiveInitialValues}
          onFinish={(values) => {
            if (modalOnly || addAndSaveRef.current) {
              addAndSaveRef.current = false;
              const currentValues = form.getFieldsValue(true);
              const currentObjectives = Array.isArray(currentValues.objectives) ? currentValues.objectives : [];
              onSave([...currentObjectives, values]);
            } else {
              const currentObjectives = form.getFieldValue("objectives") || [];
              const newObjectiveIndex = currentObjectives.length;
              addObjectiveRef.current?.(values);
              setActiveObjectiveKeys([String(newObjectiveIndex)]);
              setActiveKpiKeys((current) => ({
                ...current,
                [String(newObjectiveIndex)]: ["0"],
              }));
            }
            setObjectiveModalOpen(false);
            objectiveForm.resetFields();
            setActiveModalKpiKeys(["0"]);
          }}
        >
          {canUseObjectiveBank && planId ? (
            <Form.Item label={t("Objective bank", "مكتبة الأهداف")}>
              <Select
                allowClear
                showSearch
                filterOption={false}
                placeholder={t("Search and select an objective from the bank", "ابحث واختر هدفاً من مكتبة الأهداف")}
                options={objectiveBankOptions}
                loading={objectiveBankQuery.isLoading || objectiveBankQuery.isFetchingNextPage}
                notFoundContent={objectiveBankQuery.isError
                  ? t("Could not load objective bank", "تعذر تحميل مكتبة الأهداف")
                  : objectiveBankQuery.isLoading
                    ? t("Loading objectives...", "جاري تحميل الأهداف...")
                    : t("No objectives found", "لا توجد أهداف")}
                onChange={(value) => {
                  if (value) selectObjectiveBankEntry(Number(value));
                }}
                onPopupScroll={(event) => {
                  const target = event.currentTarget;
                  if (target.scrollTop + target.clientHeight >= target.scrollHeight - 48 &&
                    objectiveBankQuery.hasNextPage && !objectiveBankQuery.isFetchingNextPage) {
                    void objectiveBankQuery.fetchNextPage();
                  }
                }}
                onSearch={setObjectiveBankSearch}
                style={{ width: "100%" }}
                optionRender={(option) => {
                  const entry = (option.data as any).entry as ObjectiveBankEntry;
                  return (
                    <Space orientation="vertical" size={2}>
                      <Typography.Text>{bilingual(entry.text, ar)}</Typography.Text>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        {bilingual(entry.category?.name, ar)}
                        {entry.department?.name ? " · " + bilingual(entry.department.name, ar) : ""}
                        {" · " + (entry.kpis || []).length + " " + t("KPIs", "مؤشرات")}
                      </Typography.Text>
                    </Space>
                  );
                }}
              />
              {objectiveBankQuery.isError ? (
                <Typography.Text type="danger">{(objectiveBankQuery.error as Error).message}</Typography.Text>
              ) : null}
            </Form.Item>
          ) : null}
          <Form.Item name="category_id" label={t("Category", "التصنيف")} rules={[{ required: true }]}>
            <Select showSearch placeholder={t("Select objective category", "اختر تصنيف الهدف")} optionFilterProp="label" options={categories.map((category) => ({ value: category.id, label: bilingual(category.name, ar) }))} />
          </Form.Item>
          <Form.Item name={["text", "en"]} label={t("Objective text (English)", "نص الهدف (بالإنجليزية)")} rules={[{ required: true, whitespace: true, max: 2000 }]}>
            <Input dir="ltr" placeholder="Enter objective in English" suffix={<ObjectiveModalWordingTools form={objectiveForm} planId={planId} enabled={canAnalyzeSmart} language="en" t={t} />} />
          </Form.Item>
          <Form.Item name={["text", "ar"]} label={t("Objective text (Arabic)", "نص الهدف (بالعربية)")} rules={[{ required: true, whitespace: true, max: 2000 }]}>
            <Input dir="rtl" placeholder="أدخل الهدف بالعربية" suffix={<ObjectiveModalWordingTools form={objectiveForm} planId={planId} enabled={canAnalyzeSmart} language="ar" t={t} />} />
          </Form.Item>
          <Form.List name="kpis">
            {(kpiFields, { add: addKpi, remove: removeKpi }) => (
              <Space orientation="vertical" size={14} style={{ width: "100%" }}>
                <Collapse
                  bordered={false}
                  expandIconPlacement="end"
                  className="plan-kpi-collapse"
                  expandIcon={({ isActive }) => <CaretRightOutlined rotate={isActive ? 90 : 0} style={{ color: token.colorPrimary, fontSize: 13, transition: "transform .2s" }} />}
                  activeKey={activeModalKpiKeys}
                  onChange={(keys) => setActiveModalKpiKeys(Array.isArray(keys) ? keys.map(String) : [String(keys)])}
                  items={kpiFields.map((field, index) => ({
                    key: String(field.name),
                    label: bilingual(objectiveForm.getFieldValue(["kpis", field.name, "name"]), ar) || `${t("New KPI", "مؤشر جديد")} ${index + 1}`,
                    style: kpiPanelStyle,
                    extra: kpiFields.length > 1 ? (
                      <Popconfirm title={t("Delete KPI?", "حذف مؤشر الأداء؟")} okText={t("Delete", "حذف")} cancelText={t("Cancel", "إلغاء")} okButtonProps={{ danger: true }} onConfirm={() => {
                        removeKpi(field.name);
                        setActiveModalKpiKeys((current) => current.filter((key) => key !== String(field.name)));
                      }}>
                        <Button className="plan-kpi-delete-button" danger type="text" size="small" icon={<DeleteOutlined />} onClick={(event) => event.stopPropagation()}>{t("Delete", "حذف")}</Button>
                      </Popconfirm>
                    ) : null,
                    children: (
                      <div>
                        <Form.Item name={[field.name, "name", "en"]} label={t("KPI name (English)", "اسم المؤشر (بالإنجليزية)")} rules={[{ required: true, whitespace: true, max: 1000 }]}><Input dir="ltr" placeholder="Enter KPI name in English" suffix={<ObjectiveModalKpiWordingSuffix form={objectiveForm} kpiIndex={field.name} planId={planId} enabled={canAnalyzeSmart} language="en" t={t} />} /></Form.Item>
                        <Form.Item name={[field.name, "name", "ar"]} label={t("KPI name (Arabic)", "اسم المؤشر (بالعربية)")} rules={[{ required: true, whitespace: true, max: 1000 }]}><Input dir="rtl" placeholder="أدخل اسم المؤشر بالعربية" suffix={<ObjectiveModalKpiWordingSuffix form={objectiveForm} kpiIndex={field.name} planId={planId} enabled={canAnalyzeSmart} language="ar" t={t} />} /></Form.Item>
                        <Row gutter={[12, 0]}>
                          <Col xs={24} md={12}>
                            <Form.Item name={[field.name, "measurement_type"]} label={t("Type", "النوع")} rules={[{ required: true }]}>
                              <Select placeholder={t("Select measurement type", "اختر نوع القياس")} options={measurementTypes.map((item) => ({ value: item.value, label: bilingual(item.label, ar) }))} onChange={(value) => objectiveForm.setFieldValue(["kpis", field.name, "unit"], measurementTypes.find((item) => item.value === value)?.units?.[0]?.value)} />
                            </Form.Item>
                          </Col>
                          <Form.Item name={[field.name, "unit"]} hidden><Input /></Form.Item>
                          <Col xs={24} md={12}>
                            <Form.Item name={[field.name, "direction"]} label={t("Direction", "الاتجاه")} rules={[{ required: true }]}>
                              <Select placeholder={t("Select direction", "اختر الاتجاه")} options={directions.map((direction) => ({ value: direction, label: direction === "higher" ? t("Higher is better", "الأعلى أفضل") : t("Lower is better", "الأقل أفضل") }))} />
                            </Form.Item>
                          </Col>
                          <Col xs={24} md={12}>
                            <Form.Item name={[field.name, "target"]} label={t("Target", "المستهدف")} rules={[{ required: true }, { validator: async (_, value) => {
                              if (objectiveForm.getFieldValue(["kpis", field.name, "measurement_type"]) === "percentage" && value != null && Number(value) > maxPercentageTarget) throw new Error(t(`Percentage target cannot exceed ${maxPercentageTarget}.`, `لا يمكن أن يتجاوز مستهدف النسبة المئوية ${maxPercentageTarget}.`));
                            } }]}>
                              <InputNumber min={0} max={objectiveForm.getFieldValue(["kpis", field.name, "measurement_type"]) === "percentage" ? maxPercentageTarget : undefined} placeholder={t("Enter target", "أدخل المستهدف")} style={{ width: "100%" }} />
                            </Form.Item>
                          </Col>
                          <Col xs={24} md={12}>
                            <Form.Item name={[field.name, "weight_pct"]} label={t("Weight %", "الوزن %")} rules={[{ required: true, message: t("Weight is required", "الوزن مطلوب") }, { validator: async (_, value) => {
                              if (value === undefined || value === null || value === "") return;
                              const allKpis = objectiveForm.getFieldValue("kpis") || [];
                              const otherWeights = allKpis.reduce((sum: number, kpi: any, kpiIndex: number) => kpiIndex === index ? sum : sum + (Number(kpi?.weight_pct) || 0), 0);
                              const remaining = Math.max(0, 100 - otherWeights);
                              if (Number(value) > remaining) throw new Error(t(`Total KPI weight cannot exceed 100%. Maximum available for this KPI is ${remaining}%.`, `إجمالي أوزان المؤشرات لا يمكن أن يتجاوز 100٪. الحد الأقصى المتاح لهذا المؤشر هو ${remaining}٪.`));
                            } }]}>
                              <InputNumber min={0} max={100} step={1} precision={0} placeholder={t("Enter whole number", "أدخل رقمًا صحيحًا")} style={{ width: "100%" }} />
                            </Form.Item>
                          </Col>
                        </Row>
                        <ObjectiveModalKpiAiTools form={objectiveForm} kpiIndex={field.name} planId={planId} enabled={canAnalyzeSmart} t={t} />
                      </div>
                    ),
                  }))}
                />
                <Button type="dashed" block icon={<PlusOutlined />} onClick={() => {
                  const nextIndex = kpiFields.length;
                  addKpi({ name: { en: "", ar: "" }, measurement_type: "number_amount", unit: measurementTypes.find((item) => item.value === "number_amount")?.units?.[0]?.value || "count", direction: "higher", target: null, baseline: null, weight_pct: undefined });
                  setActiveModalKpiKeys([String(nextIndex)]);
                }}>{t("Add KPI", "إضافة مؤشر")}</Button>
              </Space>
            )}
          </Form.List>
        </Form>
      </Modal>
    </Form>
  );
}
