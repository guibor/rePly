#include "../src/managed330.h"
#include <cassert>

int main()
{
    assert(managedReplyCanvas(1) == QSize(1620, 2160));
    assert(managedReplyCanvas(2) == QSize(954, 1696));
    assert(managedReplyCanvas(0).isEmpty());
    const QByteArray target="IMG_VERSION=\"3.30.0.115\"\n";
    assert(managedReplyMatches("reMarkable Ferrari", target) == (replyManagedModel == 1));
    assert(managedReplyMatches("reMarkable Chiappa", target) == (replyManagedModel == 2));
    assert(!managedReplyMatches("reMarkable Ferrari", "IMG_VERSION=\"3.30.0.1150\"\n"));
    assert(!managedReplyMatches("reMarkable Chiappa unknown", target));
    const QRect move = managedReplyInkArea(2, QRectF(80, 0, 874, 1696));
    assert(move == QRect(100, 8, 834, 1612));
    const QRect clipped = managedReplyInkArea(1, QRectF(-100, -100, 2000, 2500));
    assert(QRect(0, 0, 1620, 2160).contains(clipped));
    assert(managedReplyInkArea(2, QRectF(0, 0, 100, 1696)).isEmpty());
    assert(managedReplyInkArea(2, QRectF(1200, 100, 400, 900)).isEmpty());
}
