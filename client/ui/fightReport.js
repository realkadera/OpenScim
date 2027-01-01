import React from "react";

const h = React.createElement;

// Optional encounter-owned rows. Keep restart and replay available
// even on narrow displays with a long list of damage sources.
export function FightReport({ report }) {
  if (!report) return null;
  return h(
    "details",
    { className: "fight-report" },
    h("summary", null, report.summary),
    h(
      "div",
      { className: "fight-report-body" },
      report.sections.map(({ title, rows }) =>
        h(
          "section",
          { key: title },
          h("h3", { className: "victory-modal-record-heading" }, title),
          h(
            "dl",
            { className: "victory-modal-record-list" },
            rows.map(([label, value]) =>
              h(
                "div",
                { key: label, className: "victory-modal-record-row" },
                h("dt", null, label),
                h("dd", null, value),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
