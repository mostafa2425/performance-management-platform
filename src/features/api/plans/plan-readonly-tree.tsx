"use client";

import "../plan-detail-workspace.css";

import { Alert, Button, Card, Collapse, Empty, Popconfirm, Progress, Row, Col, Space, Statistic, Tag, Tooltip, Typography } from "antd";
import { DeleteOutlined, EditOutlined, ExclamationCircleFilled, MessageOutlined, PlusOutlined } from "@ant-design/icons";
import { bilingual, commentsForTarget, type OpenComments, weightPct } from "./plan-shared";
import type { KpiUnitsMeta } from "@/lib/api/types";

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

function scoreLabel(score: unknown) {
  if (score === null || score === undefined || score === "") return null;
  const numericScore = Number(score);
  if (!Number.isFinite(numericScore)) return null;
  return numericScore <= 100 ? numericScore : numericScore / 100;
}

export function PlanReadonlyTree({
  objectives,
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
}: {
  objectives?: any[] | null;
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
}) {
  const t = (en: string, arabic: string) => ar ? arabic : en;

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
                const smartScore = scoreLabel(kpi.smart_score);
                const kpiComments = commentsForTarget(openComments || null, "kpi", kpi.id);
                const measurementType = units?.measurement_types?.find((item) => item.value === kpi.measurement_type);
                const unit = measurementType?.units?.find((item) => item.value === kpi.unit);
                return (
                  <Col xs={24} md={12} key={kpi.id ?? kpiIndex}>
                    <Card
                      className="plan-kpi-card"
                      size="small"
                      title={
                        <Space size={8}>
                          <span>{bilingual(kpi.name, ar) || t("Untitled KPI", "مؤشر بلا اسم")}</span>
                          <CommentWarning comments={kpiComments} ar={ar} />
                        </Space>
                      }
                      extra={
                        <Space size={4}>
                          <Tag color="blue">{weightPct(kpi.weight_bp).toFixed(2)}%</Tag>
                          {canEdit ? <><Button type="text" size="small" icon={<EditOutlined />} aria-label={t("Edit KPI", "تعديل مؤشر الأداء")} title={t("Edit KPI", "تعديل مؤشر الأداء")} onClick={(event) => { event.stopPropagation(); onEditKpi?.(index, kpiIndex); }} /><Popconfirm title={t("Delete this KPI?", "حذف مؤشر الأداء؟")} okText={t("Delete", "حذف")} cancelText={t("Cancel", "إلغاء")} okButtonProps={{ danger: true }} onConfirm={() => onDeleteKpi?.(index, kpiIndex)}><Button danger type="text" size="small" icon={<DeleteOutlined />} aria-label={t("Delete KPI", "حذف مؤشر الأداء")} title={t("Delete KPI", "حذف مؤشر الأداء")} onClick={(event) => event.stopPropagation()} /></Popconfirm></> : null}
                        </Space>
                      }
                    >
                      <Row gutter={[12, 12]}>
                        <Col xs={12}>
                          <Typography.Text type="secondary">{t("Measurement", "نوع القياس")}</Typography.Text>
                          <div>{bilingual(measurementType?.label, ar) || String(kpi.measurement_type || "—").replaceAll("_", " ")}</div>
                        </Col>
                        <Col xs={12}>
                          <Typography.Text type="secondary">{t("Unit", "الوحدة")}</Typography.Text>
                          <div>{bilingual(unit?.label, ar) || kpi.unit || "—"}</div>
                        </Col>
                        <Col xs={12}>
                          <Typography.Text type="secondary">{t("Target", "المستهدف")}</Typography.Text>
                          <div>{formatKpiTarget(kpi.target)}</div>
                        </Col>
                        <Col xs={12}>
                          <Typography.Text type="secondary">{t("Direction", "اتجاه الاحتساب")}</Typography.Text>
                          <div>{kpi.direction === "lower" ? t("Lower is better", "الأقل أفضل") : t("Higher is better", "الأعلى أفضل")}</div>
                        </Col>
                        {smartScore !== null ? (
                          <Col xs={24}>
                            <div className="plan-smart-score">
                              <div className="plan-smart-score-heading">
                                <Typography.Text strong>{t("SMART Score", "درجة SMART")}</Typography.Text>
                                <Tag color={smartScore >= 70 ? "success" : "warning"}>{smartScore.toFixed(0)}%</Tag>
                              </div>
                              <Progress percent={Math.max(0, Math.min(100, smartScore))} size="small" status={smartScore >= 70 ? "success" : "normal"} />
                              <Typography.Text type="secondary" className="plan-smart-score-hint">
                                {t("A score of 70% or higher is required for plan submission.", "يلزم الحصول على 70% أو أكثر لإرسال الخطة.")}
                              </Typography.Text>
                            </div>
                          </Col>
                        ) : null}
                      </Row>
                      <CommentList comments={commentsForTarget(openComments || null, "kpi", kpi.id)} />
                    </Card>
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
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {totalObjectiveWeightExceeded
                ? t("Reduce the total to 100% before submission.", "قلل الإجمالي إلى 100% قبل الإرسال.")
                : totalObjectiveWeightValid
                  ? t("All objective weights add up to 100%.", "مجموع أوزان الأهداف يساوي 100%.")
                  : t("All objectives must add up to 100%.", "يجب أن يساوي مجموع أوزان الأهداف 100%.")}
            </Typography.Text>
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
