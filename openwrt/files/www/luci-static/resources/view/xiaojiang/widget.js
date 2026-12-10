'use strict';
'require baseclass';
'require rpc';
'require poll';

var callFlow = rpc.declare({ object: 'xiaojiang', method: 'flow' });
var box = null;
var started = false;
var lastData = null;
var range = null;

var RANGES = [ 7, 15, 30 ];
var SVG_NS = 'http://www.w3.org/2000/svg';

function gb(mb) {
	return (mb / 1024).toFixed(2) + ' GB';
}

function clear(node) {
	while (node.firstChild)
		node.removeChild(node.firstChild);
}

function storeRange(value) {
	try { window.localStorage.setItem('xjFlowRange', String(value)); }
	catch (e) { }
}

function restoreRange() {
	try {
		var value = parseInt(window.localStorage.getItem('xjFlowRange'), 10);
		return RANGES.indexOf(value) >= 0 ? value : null;
	}
	catch (e) {
		return null;
	}
}

function pickRange(data) {
	var saved = restoreRange();
	if (saved != null)
		return saved;

	var fallback = parseInt(data.default_range, 10);
	if (RANGES.indexOf(fallback) >= 0)
		return fallback;

	return 7;
}

function progress(used, total, free) {
	var wrap = E('div', { style: 'margin-top:14px' });

	if (!(total > 0)) {
		wrap.appendChild(E('div', { style: 'font-size:12px;opacity:.6' }, [
			_('不限量套餐')
		]));
		return wrap;
	}

	var percent = Math.min(100, Math.max(0, used / total * 100));
	var color = percent >= 90 ? '#ef4444' : (percent >= 75 ? '#f59e0b' : '#3b82f6');

	wrap.appendChild(E('div', {
		style: 'display:flex;justify-content:space-between;align-items:baseline;' +
			'font-size:12px;margin-bottom:6px;gap:8px'
	}, [
		E('span', { style: 'font-weight:600' }, [
			_('已用') + ' ' + percent.toFixed(1) + '%'
		]),
		E('span', { style: 'opacity:.6' }, [
			free < 0 ? _('不限量') : _('剩余') + ' ' + gb(free)
		])
	]));

	wrap.appendChild(E('div', {
		style: 'height:9px;border-radius:999px;background:#e6eaf1;overflow:hidden;' +
			'box-shadow:inset 0 1px 2px rgba(0,0,0,.08)'
	}, [
		E('div', {
			style: 'height:9px;width:' + (percent > 0 ? Math.max(percent, 0.8) : 0).toFixed(2) +
				'%;border-radius:999px;background:' + color + ';transition:width .45s ease'
		})
	]));

	return wrap;
}

function svgEl(name, attrs, children) {
	var node = document.createElementNS(SVG_NS, name);

	if (attrs) {
		for (var key in attrs) {
			if (Object.prototype.hasOwnProperty.call(attrs, key))
				node.setAttribute(key, attrs[key]);
		}
	}

	if (children) {
		for (var i = 0; i < children.length; i++)
			node.appendChild(children[i]);
	}

	return node;
}

function fmtTick(gbValue) {
	if (gbValue >= 10)
		return gbValue.toFixed(0);
	if (gbValue >= 1)
		return gbValue.toFixed(1);
	return gbValue.toFixed(2);
}

function smoothPath(points, topY, bottomY) {
	if (points.length == 0)
		return '';
	if (points.length == 1)
		return 'M' + points[0].x + ',' + points[0].y;

	var d = 'M' + points[0].x + ',' + points[0].y;
	var clamp = function(y) {
		return Math.max(topY, Math.min(bottomY, y));
	};

	for (var i = 0; i < points.length - 1; i++) {
		var p0 = points[i - 1] || points[i];
		var p1 = points[i];
		var p2 = points[i + 1];
		var p3 = points[i + 2] || p2;

		var c1x = p1.x + (p2.x - p0.x) / 6;
		var c1y = clamp(p1.y + (p2.y - p0.y) / 6);
		var c2x = p2.x - (p3.x - p1.x) / 6;
		var c2y = clamp(p2.y - (p3.y - p1.y) / 6);

		d += ' C' + c1x.toFixed(2) + ',' + c1y.toFixed(2) +
			' ' + c2x.toFixed(2) + ',' + c2y.toFixed(2) +
			' ' + p2.x.toFixed(2) + ',' + p2.y.toFixed(2);
	}

	return d;
}

function chart(days, rangeDays) {
	var list = (Array.isArray(days) ? days : []).slice(0, rangeDays);

	if (list.length == 0) {
		return E('div', {
			style: 'font-size:12px;opacity:.55;margin:16px 0 6px;text-align:center'
		}, [ _('暂无每日数据') ]);
	}

	var ordered = list.slice().reverse();
	var maxMb = 0;

	for (var i = 0; i < ordered.length; i++)
		if ((ordered[i].used_mb || 0) > maxMb)
			maxMb = ordered[i].used_mb || 0;

	var maxGb = maxMb / 1024;
	var stepGb = maxGb <= 1 ? 0.2 : (maxGb <= 3 ? 0.5 : (maxGb <= 8 ? 1 :
		(maxGb <= 20 ? 2 : (maxGb <= 50 ? 5 : 10))));
	var topGb = Math.max(stepGb, Math.ceil(maxGb / stepGb) * stepGb);

	var width = Math.max(280, Math.min(900, (box && box.clientWidth ? box.clientWidth : 592) - 32));
	var height = 150;
	var left = 44;
	var right = 10;
	var top = 10;
	var bottom = 24;
	var plotW = width - left - right;
	var plotH = height - top - bottom;
	var baseline = top + plotH;

	var xAt = function(index) {
		if (ordered.length == 1)
			return left + plotW / 2;
		return left + index * plotW / (ordered.length - 1);
	};

	var yAt = function(mb) {
		return top + plotH * (1 - (mb / 1024) / topGb);
	};

	var points = [];
	for (var j = 0; j < ordered.length; j++)
		points.push({ x: xAt(j), y: yAt(ordered[j].used_mb || 0) });

	var svg = svgEl('svg', {
		width: '100%',
		height: String(height),
		viewBox: '0 0 ' + width + ' ' + height,
		preserveAspectRatio: 'xMidYMid meet',
		style: 'display:block;margin-top:2px;overflow:visible'
	});

	var gradientId = 'xjFlowFill';
	svg.appendChild(svgEl('defs', {}, [
		svgEl('linearGradient', { id: gradientId, x1: '0', y1: '0', x2: '0', y2: '1' }, [
			svgEl('stop', { offset: '0%', 'stop-color': '#3b82f6', 'stop-opacity': '.30' }),
			svgEl('stop', { offset: '100%', 'stop-color': '#3b82f6', 'stop-opacity': '0' })
		])
	]));

	var ticks = [ topGb, topGb / 2, 0 ];
	for (var t = 0; t < ticks.length; t++) {
		var ty = yAt(ticks[t] * 1024);
		svg.appendChild(svgEl('line', {
			x1: String(left), x2: String(left + plotW),
			y1: String(ty), y2: String(ty),
			stroke: 'currentColor',
			'stroke-opacity': t == ticks.length - 1 ? '.22' : '.10',
			'stroke-width': '1',
			'stroke-dasharray': t == ticks.length - 1 ? '0' : '3 4'
		}));
		svg.appendChild(svgEl('text', {
			x: String(left - 7), y: String(ty + 3.5),
			'text-anchor': 'end', 'font-size': '10',
			fill: 'currentColor', 'fill-opacity': '.5'
		}, [ document.createTextNode(fmtTick(ticks[t])) ]));
	}

	if (points.length > 1) {
		var area = smoothPath(points, top, baseline) +
			' L' + points[points.length - 1].x.toFixed(2) + ',' + baseline +
			' L' + points[0].x.toFixed(2) + ',' + baseline + ' Z';
		svg.appendChild(svgEl('path', {
			d: area, fill: 'url(#' + gradientId + ')', stroke: 'none'
		}));
	}

	svg.appendChild(svgEl('path', {
		d: smoothPath(points, top, baseline),
		fill: 'none',
		stroke: '#3b82f6',
		'stroke-width': '2.2',
		'stroke-linejoin': 'round',
		'stroke-linecap': 'round'
	}));

	for (var k = 0; k < points.length; k++) {
		var item = ordered[k];
		var dot = svgEl('g', {}, [
			svgEl('circle', {
				cx: String(points[k].x), cy: String(points[k].y),
				r: '8', fill: 'transparent'
			}, [
				svgEl('title', {}, [
					document.createTextNode(item.date + '  ' + gb(item.used_mb || 0))
				])
			]),
			svgEl('circle', {
				cx: String(points[k].x), cy: String(points[k].y),
				r: '2.7', fill: '#3b82f6', stroke: '#fff', 'stroke-width': '1.5'
			})
		]);
		svg.appendChild(dot);
	}

	var labelIndexes = [ 0 ];
	var stride = Math.max(1, Math.ceil((ordered.length - 1) / 4));
	for (var m = stride; m < ordered.length - 1; m += stride)
		labelIndexes.push(m);
	if (ordered.length > 1 && labelIndexes[labelIndexes.length - 1] != ordered.length - 1)
		labelIndexes.push(ordered.length - 1);

	for (var n = 0; n < labelIndexes.length; n++) {
		var idx = labelIndexes[n];
		var anchor = (idx == 0) ? 'start' : (idx == ordered.length - 1 ? 'end' : 'middle');
		svg.appendChild(svgEl('text', {
			x: String(xAt(idx)),
			y: String(height - 6),
			'text-anchor': anchor,
			'font-size': '10',
			fill: 'currentColor',
			'fill-opacity': '.5'
		}, [ document.createTextNode(ordered[idx].date.slice(5)) ]));
	}

	return svg;
}

function rangeTabs() {
	var wrap = E('div', {
		style: 'display:inline-flex;gap:2px;padding:3px;border-radius:10px;' +
			'background:rgba(127,127,127,.12)'
	});

	for (var i = 0; i < RANGES.length; i++) {
		(function(value) {
			var active = value == range;
			wrap.appendChild(E('button', {
				type: 'button',
				style: 'border:0;cursor:pointer;font-size:11px;line-height:1;' +
					'padding:6px 9px;border-radius:7px;font-weight:600;' +
					(active
						? 'background:#3b82f6;color:#fff;box-shadow:0 1px 3px rgba(59,130,246,.35)'
						: 'background:transparent;color:inherit;opacity:.6'),
				click: function() {
					if (range == value)
						return;
					range = value;
					storeRange(value);
					if (lastData)
						render(lastData);
				}
			}, [ value + _('天') ]));
		})(RANGES[i]);
	}

	return wrap;
}

function render(data) {
	if (!box || !box.isConnected)
		return;

	data = data || {};
	lastData = data;

	if (range == null)
		range = pickRange(data);

	clear(box);

	box.appendChild(E('div', {
		style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px'
	}, [
		E('strong', { style: 'font-size:15px' }, [ _('小鲸流量') ]),
		E('a', { href: L.url('admin/services/xiaojiang'), style: 'font-size:12px' }, [ _('设置') ])
	]));

	if (!data.ok) {
		box.appendChild(E('div', { style: 'font-size:13px;opacity:.7;padding:6px 0' }, [
			data.error || _('等待首次采集…')
		]));
		return;
	}

	var used = data.used_mb || 0;
	var total = data.total_mb || 0;
	var free = (data.free_mb == null) ? -1 : data.free_mb;
	var days = Array.isArray(data.days) ? data.days : [];

	box.appendChild(E('div', {
		style: 'display:flex;align-items:baseline;gap:8px;flex-wrap:wrap'
	}, [
		E('span', { style: 'font-size:12px;opacity:.6' }, [ _('今日用量') ]),
		E('strong', { style: 'font-size:24px;line-height:1.1' }, [ gb(data.today_mb || 0) ]),
		E('span', { style: 'font-size:11px;opacity:.55;margin-left:auto' }, [
			data.card ? _('卡号') + ' ' + data.card : ''
		])
	]));

	var cell = function(label, value) {
		return E('div', {}, [
			E('div', { style: 'font-size:11px;opacity:.55;margin-bottom:2px' }, [ label ]),
			E('div', { style: 'font-size:14px;font-weight:600' }, [ value ])
		]);
	};

	box.appendChild(E('div', {
		style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px'
	}, [
		cell(_('已用'), gb(used)),
		cell(_('总量'), total > 0 ? gb(total) : _('未知')),
		cell(_('剩余'), free < 0 ? _('不限量') : gb(free))
	]));

	box.appendChild(progress(used, total, free));

	box.appendChild(E('div', {
		style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:14px'
	}, [
		E('span', { style: 'font-size:12px;opacity:.6' }, [ _('每日用量') ]),
		rangeTabs()
	]));

	box.appendChild(chart(days, range));

	var hint = '';
	if (days.length > 0 && days.length < range)
		hint = _('接口仅提供') + ' ' + days.length + _('天历史');

	box.appendChild(E('div', {
		style: 'display:flex;justify-content:space-between;gap:8px;font-size:11px;opacity:.55;margin-top:4px'
	}, [
		E('span', {}, [ hint ]),
		E('span', {}, [ data.updated ? _('更新于') + ' ' + data.updated.slice(5, 16) : '' ])
	]));
}

function load() {
	return L.resolveDefault(callFlow(), { ok: false }).then(render);
}

function mount(root) {
	var existing = document.getElementById('xj-flow-card');
	if (existing && root.contains(existing)) {
		box = existing;
		load();
		return;
	}

	box = E('div', {
		id: 'xj-flow-card',
		'class': 'mud-card',
		style: 'margin:12px 0;padding:14px 16px;border-radius:16px;box-sizing:border-box'
	});

	var hero = root.querySelector('.mud-hero');
	if (hero && hero.parentNode === root)
		root.insertBefore(box, hero.nextSibling);
	else
		root.appendChild(box);

	if (!started) {
		started = true;
		poll.add(load, 60);
	}

	load();
}

return baseclass.extend({
	mount: mount
});
