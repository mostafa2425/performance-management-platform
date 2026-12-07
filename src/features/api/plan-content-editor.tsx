"use client";

import { Alert, Button, Card, Col, Collapse, Drawer, Empty, Form, Input, InputNumber, Modal, Popconfirm, Progress, Row, Select, Skeleton, Space, Tag, Typography } from "antd";
import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import type { KpiUnitsMeta, ObjectiveBankEntry, ObjectiveCategory } from "@/lib/api/types";
import { plansApi } from "@/lib/api/endpoints";
import { commentsForTarget, type OpenComments } from "./plans/plan-shared";

type ObjectiveDraft = {
  id?: number;
  category_id?: number;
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
  }>;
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
}) {
  const form = Form.useFormInstance();
  const measurementType = Form.useWatch(["objectives", objectiveIndex, "kpis", kpiField.name, "measurement_type"], form);
  const kpiId = Form.useWatch(["objectives", objectiveIndex, "kpis", kpiField.name, "id"], form);
  const unitOptions =
    measurementTypes.find((item) => item.value === measurementType)?.units || measurementTypes[0]?.units || [];

  const kpiName = Form.useWatch(["objectives", objectiveIndex, "kpis", kpiField.name, "name"], form);
  const kpiWeight = Form.useWatch(["objectives", objectiveIndex, "kpis", kpiField.name, "weight_pct"], form);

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
      <Form.Item name={[kpiField.name, "id"]} hidden>
        <Input />
      </Form.Item>
      <Form.Item label={t("KPI name (English)", "اسم المؤشر (بالإنجليزية)")} name={[kpiField.name, "name", "en"]} rules={[{ required: true, whitespace: true, max: 1000 }]}>
        <Input dir="ltr" maxLength={1000} showCount placeholder="Enter KPI name in English" />
      </Form.Item>
      <Form.Item label={t("KPI name (Arabic)", "اسم المؤشر (بالعربية)")} name={[kpiField.name, "name", "ar"]} rules={[{ required: true, whitespace: true, max: 1000 }]}>
        <Input dir="rtl" maxLength={1000} showCount placeholder="أدخل اسم المؤشر بالعربية" />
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
        <Col xs={24} md={12}>
          <Form.Item name={[kpiField.name, "unit"]} label={t("Unit", "الوحدة")} rules={[{ required: true }]}>
            <Select
              placeholder={t("Select unit", "اختر الوحدة")}
              options={unitOptions.map((item) => ({
                value: item.value,
                label: bilingual(item.label, ar),
              }))}
            />
          </Form.Item>
        </Col>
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
    </Card>
  );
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
}: Props) {
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const [form] = Form.useForm<{ objectives: ObjectiveDraft[] }>();
  const [objectiveModalOpen, setObjectiveModalOpen] = useState(false);
  const [objectiveBankOpen, setObjectiveBankOpen] = useState(false);
  const [objectiveBankSearch, setObjectiveBankSearch] = useState("");
  const [objectiveBankCategoryId, setObjectiveBankCategoryId] = useState<number | undefined>();
  const objectiveBankQuery = useInfiniteQuery({
    queryKey: ["plans", planId, "objective-bank", objectiveBankSearch],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => plansApi.objectiveBank(planId!, {
      page: pageParam,
      per_page: 100,
      "filter[search]": objectiveBankSearch || undefined,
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
    enabled: objectiveModalOpen && Boolean(planId) && canUseObjectiveBank,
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
        weight_pct: baseWeight + (index === kpis.length - 1 ? remainder : 0),
      })),
    });
  };
  const [objectiveFormKey, setObjectiveFormKey] = useState(0);
  const [handledAddRequest, setHandledAddRequest] = useState(addObjectiveRequest);
  const [activeObjectiveKeys, setActiveObjectiveKeys] = useState<string[]>([]);
  const [activeKpiKeys, setActiveKpiKeys] = useState<Record<string, string[]>>({});
  const [objectiveForm] = Form.useForm();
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
    if (fields.length) form.setFields(fields);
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
                            <Input dir="ltr" maxLength={2000} showCount disabled={Boolean(form.getFieldValue(["objectives", field.name, "id"]))} placeholder="Enter objective in English" />
                          </Form.Item>
                          <Form.Item
                            name={[field.name, "text", "ar"]}
                            label={t("Objective text (Arabic)", "نص الهدف (بالعربية)")}
                            rules={[{ required: true, whitespace: true, max: 2000, message: t("Arabic objective text is required (max 2,000 characters).", "نص الهدف بالعربية مطلوب (بحد أقصى 2000 حرف).") }]}
                          >
                            <Input dir="rtl" maxLength={2000} showCount disabled={Boolean(form.getFieldValue(["objectives", field.name, "id"]))} placeholder="أدخل الهدف بالعربية" />
                          </Form.Item>
                          <Form.List name={[field.name, "kpis"]}>
                            {(kpiFields, kpiOps) => (
                              <Space orientation="vertical" style={{ width: "100%" }} size={8}>
                                <Collapse
                                  bordered={false}
                                  activeKey={activeKpiKeys[String(field.name)] || []}
                                  onChange={(keys) => setActiveKpiKeys((current) => ({
                                    ...current,
                                    [String(field.name)]: Array.isArray(keys) ? keys.map(String) : [String(keys)],
                                  }))}
                                  items={kpiFields.map((kpiField, kpiIndex) => ({
                                    key: String(kpiField.name),
                                    label: t("KPI", "مؤشر الأداء") + " " + (kpiIndex + 1),
                                    children: (
                                      <KpiFields
                                        objectiveIndex={field.name}
                                        kpiField={kpiField}
                                        measurementTypes={measurementTypes}
                                        directions={directions}
                                        maxPercentageTarget={maxPercentageTarget}
                                        ar={ar}
                                        t={t}
                                        canRemove={kpiFields.length > 1}
                                        onRemove={() => kpiOps.remove(kpiField.name)}
                                        openComments={openComments}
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
            const response = objectiveBankQuery.data as any;
            const entries = Array.isArray(response) ? response : Array.isArray(response?.data) ? response.data : [];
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

      <Modal
        open={objectiveModalOpen}
        title={t("Add objective", "إضافة هدف")}
        width={820}
        onCancel={() => setObjectiveModalOpen(false)}
        footer={
          <Space wrap>
            <Button onClick={() => setObjectiveModalOpen(false)}>
              {t("Cancel", "إلغاء")}
            </Button>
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
            <Input dir="ltr" maxLength={2000} showCount placeholder="Enter objective in English" />
          </Form.Item>
          <Form.Item name={["text", "ar"]} label={t("Objective text (Arabic)", "نص الهدف (بالعربية)")} rules={[{ required: true, whitespace: true, max: 2000 }]}>
            <Input dir="rtl" maxLength={2000} showCount placeholder="أدخل الهدف بالعربية" />
          </Form.Item>
          <Form.List name="kpis">
            {(kpiFields, { add: addKpi, remove: removeKpi }) => (
              <Space orientation="vertical" size={12} style={{ width: "100%" }}>
                {kpiFields.map((field, index) => (
                  <Card key={field.key} size="small" title={t("KPI", "مؤشر الأداء") + " " + (index + 1)}
                    extra={kpiFields.length > 1 ? (
                      <Popconfirm title={t("Delete KPI?", "حذف المؤشر؟")} okText={t("Delete", "حذف")} cancelText={t("Cancel", "إلغاء")} okButtonProps={{ danger: true }} onConfirm={() => removeKpi(field.name)}>
                        <Button danger type="text" icon={<DeleteOutlined />}>{t("Delete", "حذف")}</Button>
                      </Popconfirm>
                    ) : null}>
                    <Form.Item name={[field.name, "name", "en"]} label={t("KPI name (English)", "اسم المؤشر (بالإنجليزية)")} rules={[{ required: true, whitespace: true, max: 1000 }]}><Input dir="ltr" maxLength={1000} showCount placeholder="Enter KPI name in English" /></Form.Item>
                    <Form.Item name={[field.name, "name", "ar"]} label={t("KPI name (Arabic)", "اسم المؤشر (بالعربية)")} rules={[{ required: true, whitespace: true, max: 1000 }]}><Input dir="rtl" maxLength={1000} showCount placeholder="أدخل اسم المؤشر بالعربية" /></Form.Item>
                    <Row gutter={[12, 0]}>
                      <Col xs={24} md={12}>
                        <Form.Item name={[field.name, "measurement_type"]} label={t("Type", "النوع")} rules={[{ required: true }]}>
                          <Select
                            placeholder={t("Select measurement type", "اختر نوع القياس")}
                            options={measurementTypes.map((item) => ({ value: item.value, label: bilingual(item.label, ar) }))}
                            onChange={(value) => objectiveForm.setFieldValue(["kpis", field.name, "unit"], measurementTypes.find((item) => item.value === value)?.units?.[0]?.value)}
                          />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item noStyle shouldUpdate={(previous, current) => previous.kpis?.[field.name]?.measurement_type !== current.kpis?.[field.name]?.measurement_type}>
                          {() => {
                            const selectedType = objectiveForm.getFieldValue(["kpis", field.name, "measurement_type"]);
                            const unitOptions = measurementTypes.find((item) => item.value === selectedType)?.units || [];
                            return (
                              <Form.Item name={[field.name, "unit"]} label={t("Unit", "الوحدة")} rules={[{ required: true }]}>
                                <Select placeholder={t("Select unit", "اختر الوحدة")} options={unitOptions.map((item) => ({ value: item.value, label: bilingual(item.label, ar) }))} />
                              </Form.Item>
                            );
                          }}
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item name={[field.name, "direction"]} label={t("Direction", "الاتجاه")} rules={[{ required: true }]}>
                          <Select placeholder={t("Select direction", "اختر الاتجاه")} options={directions.map((direction) => ({ value: direction, label: direction === "higher" ? t("Higher is better", "الأعلى أفضل") : t("Lower is better", "الأقل أفضل") }))} />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item
                          name={[field.name, "target"]}
                          label={t("Target", "المستهدف")}
                          rules={[
                            { required: true },
                            { validator: async (_, value) => {
                              if (objectiveForm.getFieldValue(["kpis", field.name, "measurement_type"]) === "percentage" && value != null && Number(value) > maxPercentageTarget) {
                                throw new Error(t(`Percentage target cannot exceed ${maxPercentageTarget}.`, `لا يمكن أن يتجاوز مستهدف النسبة المئوية ${maxPercentageTarget}.`));
                              }
                            } },
                          ]}
                        >
                          <InputNumber min={0} max={objectiveForm.getFieldValue(["kpis", field.name, "measurement_type"]) === "percentage" ? maxPercentageTarget : undefined} placeholder={t("Enter target", "أدخل المستهدف")} style={{ width: "100%" }} />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item
                          name={[field.name, "weight_pct"]}
                          label={t("Weight %", "الوزن %")}
                          rules={[
                            { required: true, message: t("Weight is required", "الوزن مطلوب") },
                            {
                              validator: async (_, value) => {
                                if (value === undefined || value === null || value === "") return;
                                const kpis = objectiveForm.getFieldValue("kpis") || [];
                                const otherWeights = kpis.reduce((sum: number, kpi: any, kpiIndex: number) =>
                                  kpiIndex === index ? sum : sum + (Number(kpi?.weight_pct) || 0), 0);
                                const remaining = Math.max(0, 100 - otherWeights);
                                if (Number(value) > remaining) {
                                  throw new Error(t(
                                    `Total KPI weight cannot exceed 100%. Maximum available for this KPI is ${remaining}%.`,
                                    `إجمالي أوزان المؤشرات لا يمكن أن يتجاوز 100٪. الحد الأقصى المتاح لهذا المؤشر هو ${remaining}٪.`
                                  ));
                                }
                              },
                            },
                          ]}
                        >
                          <InputNumber min={0} max={100} step={1} precision={0} placeholder={t("Enter whole number", "أدخل رقمًا صحيحًا")} style={{ width: "100%" }} />
                        </Form.Item>
                      </Col>
                    </Row>
                  </Card>
                ))}
                <Button type="dashed" block icon={<PlusOutlined />} onClick={() => addKpi({ name: { en: "", ar: "" }, measurement_type: "number_amount", unit: measurementTypes.find((item) => item.value === "number_amount")?.units?.[0]?.value || "count", direction: "higher", target: null, baseline: null, weight_pct: undefined })}>
                  {t("Add KPI", "إضافة مؤشر")}
                </Button>
              </Space>
            )}
          </Form.List>
        </Form>
      </Modal>
    </Form>
  );
}
