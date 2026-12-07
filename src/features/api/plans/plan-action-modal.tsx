"use client";

import { useMemo, useState } from "react";
import { Alert, Button, Input, Modal, Select, Space, Tag, Typography } from "antd";
import { CheckCircleFilled, CloseOutlined } from "@ant-design/icons";
import { bilingual, resolveActionLabel } from "./plan-shared";

type CommentDraft = {
  target: "objective" | "kpi";
  id: number;
  body: string;
};

type Props = {
  open: boolean;
  action: string;
  ar: boolean;
  loading?: boolean;
  plan?: any;
  onCancel: () => void;
  onConfirm: (payload: {
    comment?: string;
    reason?: string;
    comments?: Array<{ target: string; id: number; body: string }>;
  }) => void;
};

export function PlanActionModal(props: Props) {
  return <PlanActionModalContent key={`${props.open}-${props.action}-${props.plan?.id ?? "none"}`} {...props} />;
}

function PlanActionModalContent({
  open,
  action,
  ar,
  loading,
  plan,
  onCancel,
  onConfirm,
}: Props) {
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const [comment, setComment] = useState("");
  const [itemComments, setItemComments] = useState<CommentDraft[]>([]);
  const [selectedTarget, setSelectedTarget] = useState<string>();
  const [itemBody, setItemBody] = useState("");


  const targetOptions = useMemo(() => {
    const options: Array<{ value: string; label: string }> = [];
    for (const objective of plan?.objectives || []) {
      if (objective?.id != null) {
        options.push({
          value: `objective:${objective.id}`,
          label: `${t("Objective", "هدف")}: ${bilingual(objective.text, ar) || `#${objective.id}`}`,
        });
      }
      for (const kpi of objective?.kpis || []) {
        if (kpi?.id != null) {
          options.push({
            value: `kpi:${kpi.id}`,
            label: `${t("KPI", "مؤشر")}: ${bilingual(kpi.name, ar) || `#${kpi.id}`}`,
          });
        }
      }
    }
    return options;
  }, [plan, ar]);

  const needsComment = [
    "request_modification",
    "attention_comment",
    "reopen",
  ].includes(action);
  const needsReturnComments = action === "return";
  const commentRequired =
    (needsComment && !comment.trim()) ||
    (needsReturnComments && itemComments.length === 0);

  const addItemComment = () => {
    if (!selectedTarget || !itemBody.trim()) return;
    const [target, idRaw] = selectedTarget.split(":");
    const id = Number(idRaw);
    if (!id || (target !== "objective" && target !== "kpi")) return;
    setItemComments((prev) => [
      ...prev.filter((row) => !(row.target === target && row.id === id)),
      { target, id, body: itemBody.trim() },
    ]);
    setItemBody("");
  };

  const isApprove = action === "approve" || action === "employee_approve" || action.endsWith("_approve");
  const isSubmit = action === "submit" || action === "submit_plan";
  const isReturn = action === "return";
  const modalTitle = isApprove
    ? t("Approve plan", "اعتماد الخطة")
    : isReturn
      ? t("Return plan", "إرجاع الخطة")
      : resolveActionLabel(action, ar, plan);

  return (
    <Modal
      open={open}
      title={modalTitle}
      width={560}
      okText={isApprove ? t("Approve plan", "اعتماد الخطة") : isReturn ? t("Return plan", "إرجاع الخطة") : resolveActionLabel(action, ar, plan)}
      cancelText={t("Cancel", "إلغاء")}
      onCancel={onCancel}
      onOk={() => {
        if (action === "return") {
          onConfirm({
            comment: comment.trim() || undefined,
            comments: itemComments,
          });
          return;
        }
        if (action === "reopen") {
          onConfirm({ reason: comment.trim() });
          return;
        }
        if (needsComment) {
          onConfirm({ comment: comment.trim() });
          return;
        }
        onConfirm({});
      }}
      confirmLoading={loading}
      okButtonProps={{
        disabled: commentRequired || (needsReturnComments && targetOptions.length === 0),
        danger: action === "return" || action === "delete",
      }}
      destroyOnHidden
    >
      {isApprove ? (
        <Space orientation="vertical" size={14} style={{ width: "100%" }}>
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 14,
              padding: 18,
              border: "1px solid #cbd8ea",
              borderRadius: 12,
              background: "#f5f8fc",
            }}
          >
            <div
              style={{
                display: "grid",
                flex: "0 0 40px",
                width: 40,
                height: 40,
                placeItems: "center",
                borderRadius: 10,
                background: "#e7eef8",
                color: "#163366",
              }}
            >
              <CheckCircleFilled style={{ fontSize: 21 }} aria-hidden="true" />
            </div>
            <div style={{ minWidth: 0 }}>
              <Typography.Text strong style={{ display: "block", color: "#163366", marginBottom: 5, fontSize: 15 }}>
                {t("You’re about to approve this plan", "أنت على وشك اعتماد هذه الخطة")}
              </Typography.Text>
              <Typography.Text type="secondary">
                {t(
                  "This confirms the plan as the approved version, records your decision in the workflow history, and moves it to the next stage.",
                  "يؤكد هذا الإجراء الخطة كنسخة معتمدة، ويسجل قرارك في سجل سير العمل، وينقلها إلى المرحلة التالية.",
                )}
              </Typography.Text>
            </div>
          </div>
        </Space>
      ) : isSubmit ? (
        <Space orientation="vertical" size={10} style={{ width: "100%" }}>
          <Alert
            type="info"
            showIcon
            title={t("Submit this performance plan?", "هل تريد إرسال خطة الأداء؟")}
            description={t(
              "The plan will move to the next stage for review. This action will be recorded in the workflow history.",
              "سيتم نقل الخطة إلى المرحلة التالية للمراجعة، وسيتم تسجيل الإجراء في سجل سير العمل.",
            )}
          />
        </Space>
      ) : needsReturnComments ? (
        <Space orientation="vertical" size={10} style={{ width: "100%" }}>
          <Select
            style={{ width: "100%" }}
            placeholder={t("Select objective or KPI", "اختر هدفاً أو مؤشراً")}
            options={targetOptions}
            value={selectedTarget}
            onChange={setSelectedTarget}
            disabled={targetOptions.length === 0}
          />
          <Input.TextArea
            rows={2}
            value={itemBody}
            onChange={(e) => setItemBody(e.target.value)}
            placeholder={t("Add a comment for this item", "أضف ملاحظة على هذا العنصر")}
            disabled={targetOptions.length === 0}
          />
          <Button
            type="dashed"
            size="small"
            block
            onClick={addItemComment}
            disabled={targetOptions.length === 0 || !selectedTarget || !itemBody.trim()}
          >
            {t("Add comment", "إضافة ملاحظة")}
          </Button>
          {targetOptions.length === 0 ? (
            <Typography.Text type="secondary">
              {t("No objectives or KPIs available.", "لا توجد أهداف أو مؤشرات متاحة.")}
            </Typography.Text>
          ) : null}
          {itemComments.map((row) => (
            <Space
              key={`${row.target}-${row.id}`}
              align="start"
              style={{ width: "100%", justifyContent: "space-between", padding: "8px 10px", borderRadius: 8, background: "var(--ant-color-warning-bg)" }}
            >
              <Space align="start" size={8} style={{ minWidth: 0 }}>
                <Tag color="warning" style={{ marginInlineEnd: 0 }}>{row.target === "kpi" ? "KPI" : t("Objective", "هدف")}</Tag>
                <Typography.Text style={{ whiteSpace: "pre-wrap", minWidth: 0 }}>{row.body}</Typography.Text>
              </Space>
              <Button
                type="text"
                size="small"
                danger
                icon={<CloseOutlined />}
                aria-label={t("Remove comment", "حذف الملاحظة")}
                onClick={() => setItemComments((prev) => prev.filter((item) => !(item.target === row.target && item.id === row.id)))}
              />
            </Space>
          ))}
          <Input.TextArea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t("Optional plan comment", "ملاحظة عامة اختيارية")}
          />
        </Space>
      ) : needsComment ? (
        <Input.TextArea
          rows={4}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={
            action === "reopen"
              ? t("Mandatory reopen reason", "سبب إلزامي لإعادة الفتح")
              : t("Add a required comment", "أضف تعليقاً مطلوباً")
          }
        />
      ) : (
        <Alert
          type="warning"
          showIcon
          title={t(
            "This updates the official plan workflow.",
            "سيؤدي هذا إلى تحديث سير عمل الخطة رسمياً.",
          )}
        />
      )}
    </Modal>
  );
}
