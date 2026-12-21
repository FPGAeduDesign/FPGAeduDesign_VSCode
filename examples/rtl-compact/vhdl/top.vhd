library ieee;
use ieee.std_logic_1164.all;
entity top is port(a,b,c,s0,s1:in std_logic; f,q:out std_logic); end;
architecture rtl of top is begin
f <= a and b and c;
q <= c when s1='1' else b when s0='1' else a;
end;