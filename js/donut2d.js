import {
    drag,
    select,
    scaleOrdinal,
    schemeCategory10,
    arc,
    pie
} from 'https://cdn.skypack.dev/d3@7.8.5';

export class Donut2D {
    constructor(selector, options = {}) {
        this.container = select(selector);
        this.options = {
            width: options.width || 200,
            height: options.height || 200,
            margin: options.margin || 10,
            colorScale: options.colorScale || scaleOrdinal(schemeCategory10),
            transition: options.transition || 750,
            innerRadius: options.innerRadius || 0.4, // as percentage of outer radius
            startAngle: options.startAngle || 0,
            onRotate: options.onRotate || null // callback for rotation sync
        };

        this.rotation = 0;
        this.tooltip = select('.tooltip-2d');
        this._setupScene();
        this._setupGenerators();
    }

    _setupScene() {
        // Create SVG container if not existing
        this.svg = this.container.append('svg')
            .attr('width', this.options.width)
            .attr('height', this.options.height)
            .attr('class', 'donut2d');

        // Add drag behavior for rotation
        this.svg.call(drag()
            .on('drag', this._dragged.bind(this))
            .on('start', this._dragStart.bind(this))
            .on('end', this._dragEnd.bind(this)));

        // Create chart group with margin
        this.group = this.svg.append('g')
            .attr('transform', `translate(${this.options.width/2},${this.options.height/2})`);
    }

    _setupGenerators() {
        const radius = Math.min(this.options.width, this.options.height) / 2 - this.options.margin;
        
        this.pieGenerator = pie()
            .value(d => d.value)
            .sortValues(null) // preserve data order
            .startAngle(Math.PI) // Start from left (same as 3D view)
            .endAngle(-Math.PI); // Counter-clockwise to match 3D view

        this.arcGenerator = arc()
            .innerRadius(radius * this.options.innerRadius)
            .outerRadius(radius);
    }

    _dragged(event) {
        // Convert drag movement to rotation angle
        const center = { x: this.options.width/2, y: this.options.height/2 };
        const angle = Math.atan2(event.y - center.y, event.x - center.x);
        
        if (!this.lastAngle) this.lastAngle = angle;
        
        // Calculate rotation delta
        let delta = angle - this.lastAngle;
        this.lastAngle = angle;
        
        // Update total rotation
        this.rotation += delta;
        
        // Apply rotation to the group
        this.group.attr('transform', `translate(${this.options.width/2},${this.options.height/2}) rotate(${this.rotation * 180 / Math.PI})`);

        // Notify rotation change if callback exists
        if (this.options.onRotate) {
            this.options.onRotate(this.rotation); // Keep consistent rotation direction
        }
    }

    _dragStart(event) {
        this.lastAngle = Math.atan2(
            event.y - this.options.height/2,
            event.x - this.options.width/2
        );
    }

    _dragEnd() {
        this.lastAngle = null;
    }

    /**
     * Update the chart with new data
     * @param {Array} data Array of objects with name, value properties
     */
    update(data) {
        // Generate pie layout data
        const pieData = this.pieGenerator(data);
        const total = data.reduce((sum, d) => sum + d.value, 0);

        // Update arcs
        const paths = this.group.selectAll('path')
            .data(pieData);

        // Enter new arcs
        const enterPaths = paths.enter()
            .append('path')
            .attr('fill', (d, i) => this.options.colorScale(i))
            .attr('opacity', 0);

        // Add hover interactions
        const pathSelection = enterPaths.merge(paths)
            .on('mouseover', (event, d) => {
                const percentage = ((d.endAngle - d.startAngle) / (2 * Math.PI) * 100).toFixed(1);
                const [x, y] = this.arcGenerator.centroid(d);
                const containerRect = this.container.node().getBoundingClientRect();
                const tooltipX = containerRect.left + this.options.width/2 + x;
                const tooltipY = containerRect.top + this.options.height/2 + y;
                
                this.tooltip
                    .style('opacity', 1)
                    .style('left', `${tooltipX}px`)
                    .style('top', `${tooltipY}px`)
                    .style('transform', 'translate(-50%, -50%)')
                    .html(`${percentage}%`);
            })
            .on('mouseout', () => {
                this.tooltip.style('opacity', 0);
            });

        // Apply transitions
        pathSelection
            .transition()
            .duration(this.options.transition)
            .attr('d', this.arcGenerator)
            .attr('opacity', 1);

        // Remove old arcs
        paths.exit()
            .transition()
            .duration(this.options.transition)
            .attr('opacity', 0)
            .remove();
    }
}