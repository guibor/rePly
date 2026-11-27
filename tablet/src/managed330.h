#pragma once

#include <QRect>
#include <QSize>
#include <QByteArray>
#include <QList>

// The regular installer never builds either managed profile. A managed
// payload is built for one exact target, not for all tablets on this version.
#ifndef REPLY_MANAGED_MODEL
#define REPLY_MANAGED_MODEL 0
#endif

static_assert(REPLY_MANAGED_MODEL >= 0 && REPLY_MANAGED_MODEL <= 2);
constexpr int replyManagedModel = REPLY_MANAGED_MODEL;

inline QSize managedReplyCanvas(int model)
{
    if (model == 1) return QSize(1620, 2160);
    if (model == 2) return QSize(954, 1696);
    return {};
}

inline bool managedReplyMatches(const QByteArray &hardware, const QByteArray &release)
{
    const QByteArray expectedModel = replyManagedModel == 1 ? "reMarkable Ferrari" : "reMarkable Chiappa";
    return replyManagedModel && hardware == expectedModel
        && release.split('\n').contains("IMG_VERSION=\"3.30.0.115\"");
}

inline QRect managedReplyInkArea(int model, const QRectF &viewport)
{
    const QSize canvas = managedReplyCanvas(model);
    const QRect screen(QPoint(0, 0), canvas);
    // No writing below or to the sides of the actual document viewport.
    // Use an inward rounding and an additional margin for live controls.
    const QRect crop = viewport.intersected(QRectF(screen)).toAlignedRect().adjusted(20, 8, -20, -76);
    return crop.width() >= 350 && crop.height() >= 420 ? crop : QRect();
}
