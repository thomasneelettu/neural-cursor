import Link from "next/link";

export const metadata = {
  title: "A co-pilot for a brain-controlled arm",
  description: "A simulated robot arm works out which cup a person is reaching for from a shaky brain signal, and steadies the last few inches.",
};

const rows: [string, number, number, number][] = [
  ["None", 99, 99, 92],
  ["A quarter", 82, 90, 95],
  ["Half", 28, 50, 93],
  ["Full, as recorded", 0, 5, 62],
  ["Half, and they change their mind", 31, 51, 89],
  ["Full, and they change their mind", 1, 9, 50],
];

export default function Page() {
  return (
    <main>
      <nav><Link href="/">Arm: how decoders age</Link><Link href="/cursor">Cursor: decoding live</Link><span aria-current="page">Arm: co-pilot</span></nav>
      <h1>A co-pilot for a shaky brain signal</h1>
      <p>Steering a robot arm with a noisy brain signal knocks things over. This co-pilot works out which cup someone is reaching for and steadies the last few inches, while they stay in charge. It&apos;s a simulation of the SO-101, a low-cost open-source arm.</p>
      <figure>
        <video src="/copilot.mp4" poster="/copilot.jpg" controls muted playsInline preload="metadata" aria-label="Two simulated arms get the same shaky signal. With smoothing only, the arm knocks cups over. With the co-pilot, it lifts the right cup." />
        <figcaption>Same scene and same signal on both sides. I picked three scenes where smoothing failed and the co-pilot worked. The scores cover all 100.</figcaption>
      </figure>

      <section>
        <h2>It helps most when the signal is bad</h2>
        <p>Times it picked up the right cup out of three, in 100 new scenes per row. Each number is good to about 10 either way.</p>
        <div className="scroll"><table><thead><tr><th>Noise, compared with the recordings</th><th>Raw</th><th>Smoothing</th><th>Co-pilot</th></tr></thead><tbody>
          {rows.map(([name, ...n]) => <tr key={name}><td>{name}</td>{n.map((x, i) => <td key={i} className="num">{x}</td>)}</tr>)}
        </tbody></table></div>
        <p>With a perfect signal it gets in the way slightly. It also has to see well: at half noise, success drops from 93 to 79, 61 and 46 as the camera error grows from 5 mm to 10, 15 and 20 mm.</p>
      </section>

      <section>
        <h2>How it decides</h2>
        <p>Nobody tells it the goal. Steering toward a cup counts as evidence for that cup, and steering away counts against it. It helps only as much as it&apos;s sure, and only while the person keeps pushing. Until it&apos;s sure, it stays high enough to clear the other cups.</p>
        <p>The noise comes from recordings of a person with a spinal cord injury following a virtual arm. I decoded them, measured how the output differed from the movement, and replayed that error in the simulator.</p>
      </section>

      <section>
        <h2>What this doesn&apos;t show</h2>
        <p>The person is simulated too, as a simple controller with a 0.2 second delay. The recordings were made without live feedback, so full noise is probably harsher than real use. There are three identical cups, no clutter and no real camera, and only the gripper pads can touch things.</p>
        <p>Shared control is an established research area, and the idea isn&apos;t mine. UCLA published <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12599856/">a robotic arm copilot</a> in 2025. Neuralink lists shared autonomy as a direction it&apos;s <a href="https://neuralink.com/updates/robotic-arm-embodiment/">exploring next</a>.</p>
        <p>Data: <a href="https://dandiarchive.org/dandiset/000954">FALCON H1, DANDI 000954</a>, Rehab Neural Engineering Labs, University of Pittsburgh, CC BY 4.0. Arm model: SO-101 by TheRobotStudio, Apache 2.0. Code is on <a href="https://github.com/thomasneelettu/arm-copilot">GitHub</a>.</p>
      </section>
    </main>
  );
}
