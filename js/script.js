import { scaleOrdinal, schemeCategory10 } from 'https://cdn.skypack.dev/d3@7.8.5';
import { Donut3D } from './donut3d.js';
import { Donut2D } from './donut2d.js';

const colorScale = scaleOrdinal(schemeCategory10);

const donut3d = new Donut3D('.chart3d', {
    width: 960,
    height: 500,
    origin: { x: 480, y: 250 },
    scale: 1,
    colorScale: colorScale
});

const donut2d = new Donut2D('.chart2d', {
    width: 200,
    height: 200,
    margin: 10,
    colorScale: colorScale,
    innerRadius: 0.6,
    onRotate: (angle) => {
        donut3d.setRotation(angle);
    }
});

// Sample data
const data = [
    { name: 'A', value: 30, height: 80 },
    { name: 'B', value: 10, height: 40 },
    { name: 'C', value: 20, height: 120 },
    { name: 'D', value: 25, height: 60 },
    { name: 'E', value: 15, height: 20 },
];

// Initialize both charts
donut3d.update(data, {
    outerRadius: 200,
    innerRadius: 150,
    segments: 70
});

donut2d.update(data);