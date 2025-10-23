import {
    drag,
    select,
    scaleOrdinal,
    schemeCategory10,
} from 'https://cdn.skypack.dev/d3@7.8.5';

import {
    triangles3D,
    planes3D,
} from 'https://cdn.skypack.dev/d3-3d@1.0.0';

export class Donut3D {
    constructor(selector, options = {}) {
        this.container = select(selector);
        // Get the existing SVG dimensions if available
        const svg = this.container.select('svg');
        const width = svg.empty() ? 960 : parseFloat(svg.attr('width'));
        const height = svg.empty() ? 500 : parseFloat(svg.attr('height'));
        
        this.options = {
            width: width,
            height: height,
            origin: options.origin || { x: width/2, y: height/2 },
            scale: options.scale || 1,
            initialRotateX: options.initialRotateX || 5 * Math.PI / 6,
            initialRotateY: options.initialRotateY || 0,
            colorScale: options.colorScale || scaleOrdinal(schemeCategory10),
            transition: options.transition || 750,
            fixedTilt: options.fixedTilt || 5 * Math.PI / 6,
            tooltipFormat: options.tooltipFormat || this._defaultTooltipFormat.bind(this)
        };

        this.tooltip = select('.tooltip-3d');
        this.currentData = null;

        this.mouseX = 0;
        this.mouseY = 0;
        this.alpha = 0;
        this.beta = 0;
        this.triangles = [];
        this.planes = [];

        this._setupScene();
        this._setupProjections();
    }

    _setupScene() {
        this.svg = this.container.select('svg');
        if (this.svg.empty()) {
            this.svg = this.container.append('svg')
                .attr('width', this.options.width)
                .attr('height', this.options.height);
        }

        this.svg.call(drag()
            .on('drag', this._dragged.bind(this))
            .on('start', this._dragStart.bind(this))
            .on('end', this._dragEnd.bind(this)));

        this.group = this.svg.append('g');
    }

    _setupProjections() {
        const { origin, scale, initialRotateX, initialRotateY } = this.options;

        this.triangles3d = triangles3D()
            .rotateX(initialRotateX)
            .rotateY(initialRotateY)
            .origin(origin)
            .scale(scale);

        this.planes3d = planes3D()
            .rotateX(initialRotateX)
            .rotateY(initialRotateY)
            .origin(origin)
            .scale(scale);
    }

    _createDonutGeometry(dataArray, innerRadius, outerRadius, heightScaleFactor = 1, segsPerCategory = 1) {
        const trianglesOut = [];
        const planesOut = [];
        const total = dataArray.reduce((s, d) => s + d.value, 0);
        const maxHeight = Math.max(...dataArray.map(d => d.height)) * heightScaleFactor;
        const colorScale = this.options.colorScale;

        let angleCursor = 0;
        let prevSegmentInfo = null;

        dataArray.forEach((d, idx) => {
            const angle = (d.value / total) * Math.PI * 2;
            const start = angleCursor;
            const end = angleCursor + angle;
            const currentHeight = d.height * heightScaleFactor;

            // Generate seam face if heights differ from previous segment
            if (prevSegmentInfo && Math.abs(prevSegmentInfo.height - currentHeight) > 0.1) {
                const phi = start;
                const cos = Math.cos(phi), sin = Math.sin(phi);

                const higherHeight = Math.max(prevSegmentInfo.height, currentHeight);
                const lowerHeight = Math.min(prevSegmentInfo.height, currentHeight);
                const higherSegmentIdx = prevSegmentInfo.height > currentHeight ? idx - 1 : idx;

                const outerTop1 = { x: outerRadius * cos, y: higherHeight, z: outerRadius * sin };
                const outerBottom1 = { x: outerRadius * cos, y: lowerHeight, z: outerRadius * sin };
                const innerTop1 = { x: innerRadius * cos, y: higherHeight, z: innerRadius * sin };
                const innerBottom1 = { x: innerRadius * cos, y: lowerHeight, z: innerRadius * sin };

                const seamFace = [outerTop1, innerTop1, innerBottom1, outerBottom1];
                seamFace.id = `seam-${idx}-${idx-1}`;
                seamFace.fill = colorScale(higherSegmentIdx);
                planesOut.push(seamFace);
            }

            for (let s = 0; s < segsPerCategory; s++) {
                const t1 = start + (s / segsPerCategory) * (end - start);
                const t2 = start + ((s + 1) / segsPerCategory) * (end - start);

                const cos1 = Math.cos(t1), sin1 = Math.sin(t1);
                const cos2 = Math.cos(t2), sin2 = Math.sin(t2);

                const outerTop1 = { x: outerRadius * cos1, y: currentHeight, z: outerRadius * sin1 };
                const outerTop2 = { x: outerRadius * cos2, y: currentHeight, z: outerRadius * sin2 };
                const innerTop1 = { x: innerRadius * cos1, y: currentHeight, z: innerRadius * sin1 };
                const innerTop2 = { x: innerRadius * cos2, y: currentHeight, z: innerRadius * sin2 };

                const outerBottom1 = { x: outerRadius * cos1, y: 0, z: outerRadius * sin1 };
                const outerBottom2 = { x: outerRadius * cos2, y: 0, z: outerRadius * sin2 };
                const innerBottom1 = { x: innerRadius * cos1, y: 0, z: innerRadius * sin1 };
                const innerBottom2 = { x: innerRadius * cos2, y: 0, z: innerRadius * sin2 };

                // Walls
                const outerWall = [outerTop1, outerTop2, outerBottom2, outerBottom1];
                outerWall.id = `seg-${idx}-outer-${s}`;
                outerWall.fill = colorScale(idx);
                planesOut.push(outerWall);

                const innerWall = [innerTop2, innerTop1, innerBottom1, innerBottom2];
                innerWall.id = `seg-${idx}-inner-${s}`;
                innerWall.fill = colorScale(idx);
                planesOut.push(innerWall);

                // Top and bottom
                const topQuad = [outerTop1, innerTop1, innerTop2, outerTop2];
                topQuad.id = `seg-${idx}-top-${s}`;
                topQuad.fill = colorScale(idx);
                planesOut.push(topQuad);

                const bottomQuad = [outerBottom2, innerBottom2, innerBottom1, outerBottom1];
                bottomQuad.id = `seg-${idx}-bottom-${s}`;
                bottomQuad.fill = colorScale(idx);
                planesOut.push(bottomQuad);

                // Triangulate for caps
                const tA = [outerTop1, innerTop1, innerTop2];
                tA.id = `seg-${idx}-toptri-${s}-a`;
                tA.fill = colorScale(idx);
                const tB = [outerTop1, innerTop2, outerTop2];
                tB.id = `seg-${idx}-toptri-${s}-b`;
                tB.fill = colorScale(idx);
                trianglesOut.push(tA, tB);

                const bA = [outerBottom2, innerBottom2, innerBottom1];
                bA.id = `seg-${idx}-bottomtri-${s}-a`;
                bA.fill = colorScale(idx);
                const bB = [outerBottom2, innerBottom1, outerBottom1];
                bB.id = `seg-${idx}-bottomtri-${s}-b`;
                bB.fill = colorScale(idx);
                trianglesOut.push(bA, bB);
            }

            angleCursor = end;
            prevSegmentInfo = {
                height: currentHeight,
                angle: end,
                idx: idx
            };
        });

        // Handle seam between last and first segment
        if (Math.abs(dataArray[0].height * heightScaleFactor - prevSegmentInfo.height) > 0.1) {
            const phi = 0;
            const cos = Math.cos(phi), sin = Math.sin(phi);

            const firstHeight = dataArray[0].height * heightScaleFactor;
            const lastHeight = prevSegmentInfo.height;
            const higherHeight = Math.max(firstHeight, lastHeight);
            const lowerHeight = Math.min(firstHeight, lastHeight);
            const higherSegmentIdx = firstHeight > lastHeight ? 0 : dataArray.length - 1;

            const outerTop1 = { x: outerRadius * cos, y: higherHeight, z: outerRadius * sin };
            const outerBottom1 = { x: outerRadius * cos, y: lowerHeight, z: outerRadius * sin };
            const innerTop1 = { x: innerRadius * cos, y: higherHeight, z: innerRadius * sin };
            const innerBottom1 = { x: innerRadius * cos, y: lowerHeight, z: innerRadius * sin };

            const seamFace = [outerTop1, innerTop1, innerBottom1, outerBottom1];
            seamFace.id = `seam-0-last`;
            seamFace.fill = colorScale(higherSegmentIdx);
            planesOut.push(seamFace);
        }

        return { triangles: trianglesOut, planes: planesOut };
    }

    _defaultTooltipFormat(data) {
        return data.name || '';
    }

    _processData(data, transitionDuration) {
        const caps = this.group.selectAll('path.caps').data(data.caps, d => d.id);
        
        const enterCaps = caps.enter()
            .append('path')
            .attr('class', 'caps')
            .attr('fill', d => d.fill)
            .attr('stroke', 'none')
            .attr('fill-opacity', 0);

        enterCaps.merge(caps)
            .on('mouseover', (event, d) => {
                const segmentId = d.id.split('-')[1];
                const segmentData = this.currentData[segmentId];
                if (segmentData) {
                    this.tooltip
                        .style('opacity', 1)
                        .html(this.options.tooltipFormat(segmentData));
                }
            })
            .on('mouseout', () => {
                this.tooltip.style('opacity', 0);
            })
            .classed('d3-3d', true)
            .transition().duration(transitionDuration)
            .attr('opacity', 1)
            .attr('fill-opacity', 1)
            .attr('d', this.triangles3d.draw);

        caps.exit().remove();
        
        // Update faces
        const faces = this.group.selectAll('path.faces').data(data.faces, d => d.id);
        
        const enterFaces = faces.enter()
            .append('path')
            .attr('class', 'faces')
            .attr('fill', d => d.fill)
            .attr('stroke', 'none')
            .attr('fill-opacity', 0);

        // Add hover interactions for faces
        enterFaces.merge(faces)
            .on('mouseover', (event, d) => {
                const segmentId = d.id.split('-')[1];
                const segmentData = this.currentData[segmentId];
                if (segmentData) {
                    this.tooltip
                        .style('opacity', 1)
                        .html(this.options.tooltipFormat(segmentData));
                }
            })
            .on('mouseout', () => {
                this.tooltip.style('opacity', 0);
            })
            .classed('d3-3d', true)
            .transition().duration(transitionDuration)
            .attr('opacity', 1)
            .attr('fill-opacity', 1)
            .attr('d', this.planes3d.draw);
        
        faces.exit().remove();

        this.group.selectAll('.d3-3d').sort(this.triangles3d.sort);
    }

    _dragStart(event) {
        [this.mx, this.my] = [event.x, event.y];
    }

    _dragged(event) {
        const dy = event.y - this.my + this.mouseY;
        this.alpha = dy * Math.PI / 230 * (-1);

        const { initialRotateX, initialRotateY } = this.options;

        const rotation = {
            caps: this.triangles3d.rotateX(this.alpha + initialRotateX),
            faces: this.planes3d.rotateX(this.alpha + initialRotateX),
        };

        const data = {
            caps: rotation.caps(this.triangles),
            faces: rotation.faces(this.planes),
        };

        this._processData(data, 0);
    }

    _dragEnd(event) {
        [this.mouseX, this.mouseY] = [event.x - this.mx + this.mouseX, event.y - this.my + this.mouseY];
    }

    setRotation(angle) {
        const { fixedTilt } = this.options;
        
        const rotation = {
            caps: this.triangles3d
                .rotateX(fixedTilt)
                .rotateY(angle),
            faces: this.planes3d
                .rotateX(fixedTilt)
                .rotateY(angle),
        };

        const data = {
            caps: rotation.caps(this.triangles),
            faces: rotation.faces(this.planes),
        };

        this._processData(data, 0);
    }

    update(data, options = {}) {
        const {
            innerRadius = options.innerRadius || 40,
            outerRadius = options.outerRadius || 100,
            heightScale = 1.0,
            segments = 1
        } = options;

        this.currentData = data;

        const { triangles, planes } = this._createDonutGeometry(
            data,
            innerRadius,
            outerRadius,
            heightScale,
            segments
        );

        this.triangles = triangles;
        this.planes = planes;

        const projectedData = {
            caps: this.triangles3d(triangles),
            faces: this.planes3d(planes),
        };

        this._processData(projectedData, this.options.transition);
    }
}