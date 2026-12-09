"use client";

import "../plan-detail-workspace.css";

import { Alert, App, Button, Card, Collapse, Empty, Popconfirm, Progress, Row, Col, Space, Statistic, Tag, Tooltip, Typography } from "antd";
import { useState } from "react";
import { DeleteOutlined, EditOutlined, ExclamationCircleFilled, MessageOutlined, PlusOutlined } from "@ant-design/icons";
import { bilingual, commentsForTarget, type OpenComments, weightPct } from "./plan-shared";
import type { KpiSmartResult, KpiUnitsMeta } from "@/lib/api/types";
import { plansApi } from "@/lib/api/endpoints";

function CommentList({ comments }: { comments: Array<{ body: string }> }) {
  if (!comments.length) return null;
  return (
    <Space orientation="vertical" size={4} style={{ width: "100%", marginTop: 6 }}>
      {comments.map((comment, index) => (
        <Alert
          key={`comment-${index}`}
          type="warning"
          showIcon
          description={comment.body}
          style={{
            maxWidth: 760,
            width: "100%",
            padding: "4px 8px",
            fontSize: 12,
          }}
        />
      ))}
    </Space>
  );
}

function CommentWarning({ comments, ar }: { comments: Array<{ body: string }>; ar: boolean }) {
  if (!comments.length) return null;

  return (
    <Tooltip
      title={
        <Space orientation="vertical" size={4}>
          {comments.map((comment, index) => (
            <Typography.Text key={index} style={{ color: "inherit", whiteSpace: "pre-wrap" }}>
              {comment.body}
            </Typography.Text>
          ))}
        </Space>
      }
    >
      <span
        role="img"
        aria-label={ar ? "توجد ملاحظة إرجاع" : "Return comment available"}
        style={{ display: "inline-flex", alignItems: "center", color: "var(--ant-color-warning)", cursor: "help" }}
      >
        <ExclamationCircleFilled />
      </span>
    </Tooltip>
  );
}

function formatKpiTarget(target: unknown) {
  if (target === null || target === undefined || target === "") return "—";
  const numericTarget = Number(target);
  return Number.isFinite(numericTarget) ? String(numericTarget) : String(target);
}

export function PlanReadonlyTree({
  objectives,
  planId,
  openComments,
  units,
  ar,
  contentVisible = true,
  showRatingScale = false,
  showCategory = true,
  canEdit = false,
  onEditObjective,
  onEditKpi,
  onDeleteObjective,
  onDeleteKpi,
  onAddKpi,
  showSmart = false,
  smartBlockers = [],
}: {
  objectives?: any[] | null;
  planId?: number;
  openComments?: OpenComments;
  units?: KpiUnitsMeta;
  ar: boolean;
  contentVisible?: boolean;
  showRatingScale?: boolean;
  showCategory?: boolean;
  canEdit?: boolean;
  onEditObjective?: (objectiveIndex: number) => void;
  onEditKpi?: (objectiveIndex: number, kpiIndex: number) => void;
  onDeleteObjective?: (objectiveIndex: number) => void;
  onDeleteKpi?: (objectiveIndex: number, kpiIndex: number) => void;
  onAddKpi?: (objectiveIndex: number) => void;
  showSmart?: boolean;
  smartBlockers?: Array<{ kpi_id: number; objective_id: number; reason: "below_threshold" | "unscored"; score: number | null; threshold: number }>;
}) {
  const t = (en: string, arabic: string) => ar ? arabic : en;
  const { message } = App.useApp();
  const [smartResults, setSmartResults] = useState<Record<string, KpiSmartResult>>({});
  const [analysingKpis, setAnalysingKpis] = useState<Record<string, boolean>>({});

  if (!contentVisible) {
    return (
      <Alert
        type="info"
        showIcon
        title={t("Plan content is not visible yet for your role.", "محتوى الخطة غير ظاهر لصلاحيتك حالياً.")}
        style={{ maxWidth: 760, width: "100%" }}
      />
    );
  }

  const rows = objectives || [];
  const returnedItemComments = (openComments?.comments || []).filter(
    (comment) => comment.target === "objective" || comment.target === "kpi",
  );
  const kpiCount = rows.reduce((sum: number, objective: any) => sum + (objective.kpis || []).length, 0);
  const objectiveWeights = rows.map((objective: any) =>
    (objective.kpis || []).reduce((sum: number, kpi: any) => sum + weightPct(kpi.weight_bp), 0),
  );
  const totalObjectiveWeight = objectiveWeights.reduce((sum: number, weight: number) => sum + weight, 0);
  const totalObjectiveWeightValid = Math.abs(totalObjectiveWeight - 100) < 0.01;
  const totalObjectiveWeightExceeded = totalObjectiveWeight > 100.01;

  const objectiveItems = rows.map((objective: any, index: number) => {
    const kpis = objective.kpis || [];
    const objectiveWeight = kpis.reduce((sum: number, kpi: any) => sum + weightPct(kpi.weight_bp), 0);
    const categoryName = bilingual(objective.category_name, ar) || t("Uncategorized", "غير مصنف");
    const objectiveComments = commentsForTarget(openComments || null, "objective", objective.id);

    return {
      key: String(objective.id ?? index),
      label: (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, width: "100%", flexWrap: "wrap" }}>
          <Space wrap size={8}>
            <Typography.Text strong>{bilingual(objective.text, ar) || t("Untitled objective", "هدف بلا عنوان")}</Typography.Text>
            <CommentWarning comments={objectiveComments} ar={ar} />
            {showCategory ? <Tag>{categoryName}</Tag> : null}
          </Space>
          <Space size={8} wrap>
            <Typography.Text type="secondary">{kpis.length} {t("KPIs", "مؤشرات")}</Typography.Text>
            <Tag color="blue">{objectiveWeight.toLocaleString(ar ? "ar-EG" : "en-US", { maximumFractionDigits: 2 })}%</Tag>
            {canEdit ? <><Button type="text" size="small" icon={<EditOutlined />} aria-label={t("Edit objective", "تعديل الهدف")} title={t("Edit objective", "تعديل الهدف")} onClick={(event) => { event.stopPropagation(); onEditObjective?.(index); }} /><Popconfirm title={t("Delete this objective?", "حذف هذا الهدف؟")} description={t("All KPIs under this objective will also be deleted.", "سيتم حذف جميع مؤشرات الأداء المرتبطة بهذا الهدف أيضاً.")} okText={t("Delete", "حذف")} cancelText={t("Cancel", "إلغاء")} okButtonProps={{ danger: true }} onConfirm={() => onDeleteObjective?.(index)}><Button danger type="text" size="small" icon={<DeleteOutlined />} aria-label={t("Delete objective", "حذف الهدف")} title={t("Delete objective", "حذف الهدف")} onClick={(event) => event.stopPropagation()} /></Popconfirm></> : null}
          </Space>
        </div>
      ),
      children: (
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <CommentList comments={commentsForTarget(openComments || null, "objective", objective.id)} />
          {kpis.length ? (
            <Row gutter={[12, 12]}>
              {kpis.map((kpi: any, kpiIndex: number) => {
                const kpiKey = String(kpi.id ?? String(index) + "-" + String(kpiIndex));
                const smartBlocker = smartBlockers.find((item) => Number(item.kpi_id) === Number(kpi.id));
                const smart = smartResults[kpiKey] || kpi.smart as KpiSmartResult | undefined || (smartBlocker?.reason === "unscored" ? ({ status: "unscored", threshold: smartBlocker.threshold, score: null, passed: false } as KpiSmartResult) : undefined);
                const needsSmartAnalysis = !smart || smart.status === "unscored" || smartBlocker?.reason === "unscored";
                const runSmartAnalysis = async () => {
                  if (!planId || !kpi.name?.en?.trim() || !objective.text?.en?.trim() || !kpi.measurement_type || !kpi.direction || kpi.target == null) {
                    message.warning(t("Complete the KPI name, objective, type, direction and target before analysis.", "أكمل اسم المؤشر والهدف والنوع والاتجاه والمستهدف قبل التحليل."));
                    return;
                  }
                  setAnalysingKpis((current) => ({ ...current, [kpiKey]: true }));
                  try {
                    const result = await plansApi.smartAnalysis(planId, {
                      kpi: { name: { en: kpi.name.en, ar: kpi.name.ar || "" }, measurement_type: kpi.measurement_type, direction: kpi.direction, target: Number(kpi.target) },
                      objective: { text: { en: objective.text.en, ar: objective.text.ar || "" }, category_id: Number(objective.category_id ?? objective.category?.id) },
                    });
                    setSmartResults((current) => ({
                      ...current,
                      [kpiKey]: {
                        ...result,
                        arabic_changed_since_scoring: current[kpiKey]?.arabic_changed_since_scoring ?? false,
                      },
                    }));
                    if (result.cached) message.info(t("This content was already analysed.", "تم تحليل هذا المحتوى من قبل."));
                  } catch (error) {
                    message.error(error instanceof Error ? error.message : t("Could not run SMART Analysis.", "تعذر تشغيل تحليل SMART."));
                  } finally {
                    setAnalysingKpis((current) => ({ ...current, [kpiKey]: false }));
                  }
                };
                const kpiComments = commentsForTarget(openComments || null, "kpi", kpi.id);
                const measurementType = units?.measurement_types?.find((item) => item.value === kpi.measurement_type);
                return (
                  <Col xs={24} md={24} key={kpi.id ?? kpiIndex}>
                    <Collapse
                      size="small"
                      className="plan-kpi-collapse"
                      items={[{
                        key: kpiKey,
                        label: (
                          <Space size={8} wrap>
                            <Typography.Text strong>{bilingual(kpi.name, ar) || t("Untitled KPI", "مؤشر بلا اسم")}</Typography.Text>
                            <CommentWarning comments={kpiComments} ar={ar} />
                          </Space>
                        ),
                        extra: (
                          <Space size={6} className="plan-kpi-actions">
                            <Tag color="blue" style={{ marginInlineEnd: 0 }}>{weightPct(kpi.weight_bp).toFixed(2)}%</Tag>
                            {canEdit ? <>
                              <Button type="text" size="small"  icon={<EditOutlined />} aria-label={t("Edit KPI", "تعديل مؤشر الأداء")} title={t("Edit KPI", "تعديل مؤشر الأداء")} onClick={(event) => { event.stopPropagation(); onEditKpi?.(index, kpiIndex); }} />
                              <Popconfirm title={t("Delete this KPI?", "حذف مؤشر الأداء؟")} okText={t("Delete", "حذف")} cancelText={t("Cancel", "إلغاء")} okButtonProps={{ danger: true }} onConfirm={() => onDeleteKpi?.(index, kpiIndex)}>
                                <Button danger type="text" size="small" style={{ height: 24, minHeight: 24, maxHeight: 24, width: 24, minWidth: 24, padding: 0 }} icon={<DeleteOutlined />} aria-label={t("Delete KPI", "حذف مؤشر الأداء")} title={t("Delete KPI", "حذف مؤشر الأداء")} onClick={(event) => event.stopPropagation()} />
                              </Popconfirm>
                            </> : null}
                          </Space>
                        ),
                        children: (
                    <Card
                      id={smartBlocker ? `plan-kpi-${kpi.id}` : undefined}
                      className="plan-kpi-card"
                      size="small"
                      style={smartBlocker ? { borderColor: "var(--ant-color-warning)", background: "var(--ant-color-warning-bg)" } : undefined}
                    >
                      <Row gutter={[12, 12]}>
                        {[
                          { label: t("Measurement", "نوع القياس"), value: bilingual(measurementType?.label, ar) || String(kpi.measurement_type || "—").replaceAll("_", " ") },
                          { label: t("Target", "المستهدف"), value: formatKpiTarget(kpi.target) },
                          { label: t("Direction", "اتجاه الاحتساب"), value: kpi.direction === "lower" ? t("Lower is better", "الأقل أفضل") : t("Higher is better", "الأعلى أفضل") },
                        ].map((item) => (
                          <Col xs={8} key={item.label}>
                            <div style={{ height: "100%", minHeight: 62, padding: "9px 11px", border: "1px solid var(--ant-color-border-secondary)", borderRadius: 8, background: "var(--ant-color-fill-quaternary)" }}>
                              <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 5 }}>{item.label}</Typography.Text>
                              <Typography.Text strong style={{ display: "block", overflowWrap: "anywhere" }}>{item.value}</Typography.Text>
                            </div>
                          </Col>
                        ))}
                        {showSmart && smart ? (
                          <Col xs={24}>
                            <Space orientation="vertical" size={8} style={{ width: "100%" }}>
                              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                                <Space wrap align="center">
                                  <Typography.Text strong>{t("SMART Analysis", "تحليل SMART")}</Typography.Text>
                                  {smart.status === "passed"
                                    ? <Tag color="success">{smart.kind === "override" ? t("Passed by Admin override", "تم الاجتياز بتجاوز المسؤول") : t("Passed", "اجتاز")}</Tag>
                                    : smart.status === "below_threshold" ? <Tag color="warning">{t("Below threshold", "أقل من الحد المطلوب")}</Tag>
                                    : <Tag>{t("Needs SMART Analysis", "يحتاج إلى تحليل SMART")}</Tag>}
                                  {smart.score != null ? <Tag color={smart.passed ? "success" : "warning"}>{smart.score}/100</Tag> : null}
                                  <Typography.Text type="secondary">{t("Required", "المطلوب")}: {smart.threshold}</Typography.Text>
                                </Space>
                                {needsSmartAnalysis ? <Button type="primary" loading={Boolean(analysingKpis[kpiKey])} disabled={Boolean(analysingKpis[kpiKey])} onClick={runSmartAnalysis}>{t("SMART Analysis", "تحليل SMART")}</Button> : null}
                              </div>
                              {smart.kind === "override" && smart.override_reason ? <Typography.Text type="secondary">{t("Admin reason", "سبب تجاوز المسؤول")}: {smart.override_reason}</Typography.Text> : null}
                              {smart.arabic_changed_since_scoring ? <Typography.Text type="secondary">{t("Arabic wording changed since scoring.", "تم تعديل الصياغة العربية بعد التقييم.")}</Typography.Text> : null}
                              {smart.criteria?.length ? <Collapse size="small" items={[{ key: "smart-feedback", label: t("SMART criteria feedback", "ملاحظات معايير SMART"), children: (
                                <Row gutter={[10, 10]}>
                                  {smart.criteria.map((criterion) => <Col xs={24} sm={12} key={criterion.key}>
                                    <Card size="small" styles={{ body: { padding: 12 } }}>
                                      <Space orientation="vertical" size={6} style={{ width: "100%" }}>
                                        <Space align="center" wrap style={{ justifyContent: "space-between", width: "100%" }}>
                                          <Typography.Text strong>{String(criterion.key).replaceAll("_", " ")}</Typography.Text>
                                          <Tag color={Number(criterion.score) >= 15 ? "success" : Number(criterion.score) >= 10 ? "warning" : "error"}>{criterion.score}/20</Tag>
                                        </Space>
                                        <Progress percent={Math.max(0, Math.min(100, Number(criterion.score) * 5))} showInfo={false} size="small" />
                                        <Typography.Text type="secondary">{ar ? criterion.feedback?.ar : criterion.feedback?.en}</Typography.Text>
                                      </Space>
                                    </Card>
                                  </Col>)}
                                  {smart.improvement_areas ? <Col span={24}><Alert type="warning" showIcon title={t("Improvement areas", "مجالات التحسين")} description={ar ? smart.improvement_areas.ar : smart.improvement_areas.en} /></Col> : null}
                                </Row>
                              )}]} /> : null}
                            </Space>
                          </Col>
                        ) : null}
                        {showSmart && smartBlocker ? (
                          <Col xs={24}><Alert type="warning" showIcon title={smartBlocker.reason === "unscored" ? t("Needs SMART Analysis", "يحتاج إلى تحليل SMART") : t("SMART score is below the required threshold", "نتيجة SMART أقل من الحد المطلوب")} description={smartBlocker.score == null ? t("Analyse this KPI before submitting.", "حلل مؤشر الأداء قبل الإرسال.") : t(`Score ${smartBlocker.score}; required ${smartBlocker.threshold}.`, `النتيجة ${smartBlocker.score}؛ المطلوب ${smartBlocker.threshold}.`)} /></Col>
                        ) : null}
                      </Row>
                      <CommentList comments={commentsForTarget(openComments || null, "kpi", kpi.id)} />
                    </Card>
                        ),
                      }]}
                    />
                  </Col>
                );
              })}
            </Row>
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("No KPIs under this objective.", "لا توجد مؤشرات أداء لهذا الهدف.")} />
          )}
          {canEdit ? (
            <Button type="dashed" block icon={<PlusOutlined />} onClick={() => onAddKpi?.(index)}>
              {t("Add KPI", "إضافة مؤشر أداء")}
            </Button>
          ) : null}
        </Space>
      ),
    };
  });

  return (
    <Space className="plan-readonly-tree" orientation="vertical" size={14} style={{ width: "100%" }}>
      {returnedItemComments.length > 0 ? (
        <Card
          className="plan-detail-section plan-level-comments"
          size="small"
          styles={{ body: { padding: "10px 14px" } }}
          title={
            <Space size={8}>
              <MessageOutlined />
              <Typography.Text strong>{t("Returned comments", "ملاحظات الإرجاع")}</Typography.Text>
              <Tag color="warning">{returnedItemComments.length}</Tag>
            </Space>
          }
        >
          <Space orientation="vertical" size={8} style={{ width: "100%" }}>
            {returnedItemComments.map((comment, index) => (
              <div
                key={comment.id ?? index}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 8,
                  padding: "7px 10px",
                  borderRadius: 6,
                  background: "var(--ant-color-warning-bg)",
                }}
              >
                <Tag color="warning" style={{ marginInlineEnd: 0, flexShrink: 0 }}>
                  {comment.target === "kpi" ? t("KPI", "مؤشر") : t("Objective", "هدف")}
                </Tag>
                <Typography.Text style={{ whiteSpace: "pre-wrap", minWidth: 0 }}>
                  {comment.body}
                </Typography.Text>
              </div>
            ))}
          </Space>
        </Card>
      ) : null}

      {!rows.length ? (
        <Empty description={t("No objectives yet.", "لا توجد أهداف بعد.")} />
      ) : (
      <>
      <Row gutter={[12, 12]}>
        <Col xs={12} md={8}>
          <Card className="plan-summary-card" size="small"><Statistic title={t("Objectives", "الأهداف")} value={rows.length} /></Card>
        </Col>
        <Col xs={12} md={8}>
          <Card className="plan-summary-card" size="small"><Statistic title={t("KPIs", "مؤشرات الأداء")} value={kpiCount} /></Card>
        </Col>
        <Col xs={24} md={8}>
          <Card className="plan-summary-card plan-summary-card-weight" size="small">
            <Statistic
              title={t("Total objective weight", "إجمالي أوزان الأهداف")}
              value={Math.round(totalObjectiveWeight)}
              precision={0}
              suffix="%"
              styles={{ content: { color: totalObjectiveWeightExceeded ? "#dc2626" : totalObjectiveWeightValid ? "#16a34a" : "#163366" } }}
            />
            <Progress
              percent={Math.max(0, Math.min(100, totalObjectiveWeight))}
              showInfo={false}
              status={totalObjectiveWeightExceeded ? "exception" : totalObjectiveWeightValid ? "success" : "active"}
              size="small"
            />
            {!totalObjectiveWeightValid ? (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {totalObjectiveWeightExceeded
                  ? t("Reduce the total to 100% before submission.", "قلل الإجمالي إلى 100% قبل الإرسال.")
                  : t("All objectives must add up to 100%.", "يجب أن يساوي مجموع أوزان الأهداف 100%.")}
              </Typography.Text>
            ) : null}
          </Card>
        </Col>
      </Row>

      {showRatingScale ? (
            <Card
              className="plan-rating-scale-card"
              size="small"
              title={t("Performance rating scale (1–5)", "مقياس تقييم الأداء (1–5)")}
            >
              <div className="plan-rating-scale">
                {[
                  { level: 1, en: "Below Expectations", ar: "أقل من التوقعات", range: "0–64%" },
                  { level: 2, en: "Partially Meets", ar: "يلبي التوقعات جزئياً", range: "65–74%" },
                  { level: 3, en: "Meets Expectations", ar: "يلبي التوقعات", range: "75–89%" },
                  { level: 4, en: "Exceeds", ar: "يفوق التوقعات", range: "90–95%" },
                  { level: 5, en: "Outstanding", ar: "متميز", range: "96–100%+" },
                ].map((item) => (
                  <div className="plan-rating-scale-row" key={item.level}>
                    <Tag color="blue">{item.level}</Tag>
                    <Typography.Text strong>{ar ? item.ar : item.en}</Typography.Text>
                    <Typography.Text type="secondary">{item.range}</Typography.Text>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
      <Typography.Text type="secondary">
        {t("Expand an objective to review its KPI cards and details.", "افتح الهدف لمراجعة بطاقات مؤشرات الأداء وتفاصيلها.")}
      </Typography.Text>
      <Collapse items={objectiveItems} defaultActiveKey={[]} />
      </>
      )}
    </Space>
  );
}
