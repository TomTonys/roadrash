/* 暴力摩托 · 赛道几何与伪 3D 投影（只读；不写 state） */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};

  var C = { SEG_LEN: 10, HALF_WIDTH: 6, CAM_HEIGHT: 2.4, VFOV_DEG: 50, DRAW_DISTANCE: 120 };
  var FOG_SEG = 80;

  /* def.curves: [[at,len,c],...]  def.hills: [[at,len,meters],...]（完全由 def 决定，不用随机数） */
  function build(def) {
    var Util = RR.Util, lengthSeg = def.lengthSeg | 0, n = lengthSeg + 2;
    var segs = [], inc = [], i, k;
    for (i = 0; i < n; i++) { segs.push({ i: i, curve: 0, y: 0 }); inc.push(0); }
    var curves = def.curves || [];
    for (k = 0; k < curves.length; k++) {
      var cu = curves[k], c0 = Math.max(0, cu[0] | 0), c1 = Math.min(lengthSeg, c0 + (cu[1] | 0));
      for (i = c0; i < c1; i++) segs[i].curve = Util.clamp(cu[2], -6, 6);
    }
    var hills = def.hills || [];
    for (k = 0; k < hills.length; k++) {
      var hi = hills[k], h0 = Math.max(0, hi[0] | 0), h1 = Math.min(n, h0 + (hi[1] | 0));
      var per = (hi[2] || 0) / (hi[1] || 1);
      for (i = h0; i < h1; i++) inc[i] += per;
    }
    var y = 0;
    for (i = 1; i < n; i++) { y += inc[i]; segs[i].y = y; }
    return {
      id: def.id, name: def.name, en: def.en, theme: def.theme,
      lengthSeg: lengthSeg, segLen: C.SEG_LEN, halfWidth: C.HALF_WIDTH,
      lengthM: lengthSeg * C.SEG_LEN, def: def, segments: segs
    };
  }

  function segmentAt(track, zM) {
    var i = Math.floor(zM / track.segLen);
    if (!(i >= 0)) i = 0;
    if (i > track.lengthSeg - 1) i = track.lengthSeg - 1;
    return i;
  }
  function curveAt(track, zM) { return track.segments[segmentAt(track, zM)].curve / 6; }
  function elevAt(track, zM) { return track.segments[segmentAt(track, zM)].y; }

  /* cam:{z,x,y,w,h,horizon,focal}; p:{z,x,y}，z/x/y 均为米 */
  function project(cam, p) {
    var d = p.z - cam.z;
    if (!(d >= 0.5)) return null;
    var s = cam.focal / d;
    return { x: cam.w / 2 + s * (p.x - cam.x), y: cam.horizon + s * (cam.y - p.y), scale: s };
  }

  RR.Road = {
    C: C, FOG_SEG: FOG_SEG, build: build, segmentAt: segmentAt,
    curveAt: curveAt, elevAt: elevAt, project: project
  };
})(typeof window !== 'undefined' ? window : globalThis);
