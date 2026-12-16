import Image from "next/image";
import logo from "./logo.png";

/** The company's logo. "clase" sets the width; the height follows. */
export const Logo = ({ clase }: { clase: string }) => <Image src={logo} alt="VallaMáx, Estructuras y Publicidad" className={`h-auto ${clase}`} sizes="420px" loading="eager" />;
