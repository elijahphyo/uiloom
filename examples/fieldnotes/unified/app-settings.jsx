import React from "react";
import {MobileEntry} from "../shared/mobile-entry.jsx";
import {PlatformEntry} from "../shared/platform-entry.jsx";
export default function Screen(props){return props.device==="desktop"?<PlatformEntry {...props} screen="settings" platform="desktop"/>:<MobileEntry {...props} screen="settings"/>;}
