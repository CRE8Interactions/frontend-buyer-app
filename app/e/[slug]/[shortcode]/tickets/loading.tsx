/* While the game is on its way: a plain dark frame, the same colour the seat page opens in, with no stage, no logo and no message, so nothing has to be taken away when the page arrives. */
export default function Loading() {
  return <div aria-hidden style={{ minHeight: "100dvh", background: "#0b0d12" }} />;
}
